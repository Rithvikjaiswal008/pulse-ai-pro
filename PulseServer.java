import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadLocalRandom;

public class PulseServer {
    // Public repo: read API keys ONLY from environment variables (never hardcoded)
    private static final String API_KEY = envOrDefault("GROQ_API_KEY", "");
    private static final String GEMINI_API_KEY = envOrDefault("GEMINI_API_KEY", "");
    private static final String BASE_URL = envOrDefault(
            "GROQ_BASE_URL",
            "https://api.groq.com/openai/v1"
    );
    private static final String DEFAULT_MODEL = "openai/gpt-oss-120b";
    private static final Set<String> VALID_MODELS = Set.of(
            "openai/gpt-oss-120b",
            "qwen/qwen3.8-27b",
            "openai/gpt-oss-20b"
    );
    private static final Set<String> TOOL_MODELS = Set.of(
            "openai/gpt-oss-120b",
            "openai/gpt-oss-20b"
    );
    private static final Set<String> REASONING_EFFORT_MODELS = Set.of(
            "openai/gpt-oss-120b",
            "openai/gpt-oss-20b"
    );
    private static final Set<String> VALID_EFFORTS = Set.of("low", "medium", "high");

    private static final String MODELS_JSON = """
            {"defaultModel":"openai/gpt-oss-120b","models":[
              {"id":"__fusion__","provider":"fusion","name":"Best of All (Fusion)","shortName":"fusion","contextWindow":"Multi","description":"Queries Groq + Gemini (plus OpenAI/Claude if keyed) in parallel and synthesizes the single best answer.","capabilities":["reasoning","web","fast"],"supportsTools":true,"supportsVision":false,"supportsReasoningEffort":false,"badge":"Best"},
              {"id":"openai/gpt-oss-120b","provider":"groq","name":"GPT OSS 120B","shortName":"gpt-oss-120b","contextWindow":"131K","description":"Flagship reasoning model with Web Search & Code Interpreter.","capabilities":["reasoning","web","code"],"supportsTools":true,"supportsVision":false,"supportsReasoningEffort":true,"badge":"Flagship"},
              {"id":"gemini-3.8-flash","provider":"gemini","name":"Gemini 3.8 Flash","shortName":"gemini-3.8-flash","contextWindow":"1M","description":"Google's fast flagship multimodal model with Vision & reasoning.","capabilities":["vision","reasoning","fast"],"supportsTools":false,"supportsVision":true,"supportsReasoningEffort":false,"badge":"Gemini"},
              {"id":"gemini-3.5-flash-lite","provider":"gemini","name":"Gemini 3.5 Flash-Lite","shortName":"gemini-3.5-flash-lite","contextWindow":"1M","description":"Ultra-fast Google multimodal model with Vision.","capabilities":["fast","vision"],"supportsTools":false,"supportsVision":true,"supportsReasoningEffort":false,"badge":"Fast"},
              {"id":"qwen/qwen3.8-27b","provider":"groq","name":"Qwen 3.8 27B Vision","shortName":"qwen3.8-27b","contextWindow":"131K","description":"Live multimodal vision model for camera, screen & images.","capabilities":["vision","reasoning"],"supportsTools":false,"supportsVision":true,"supportsReasoningEffort":false,"badge":"Vision"},
              {"id":"openai/gpt-oss-20b","provider":"groq","name":"GPT OSS 20B","shortName":"gpt-oss-20b","contextWindow":"131K","description":"Ultra-fast reasoning model with Web Search & Code Interpreter.","capabilities":["fast","reasoning","web","code"],"supportsTools":true,"supportsVision":false,"supportsReasoningEffort":true,"badge":"Fast"}
            ]}""";

    private static final Path BASE_DIR = resolveBaseDir();
    private static final Path STATIC_DIR = BASE_DIR.resolve("static").normalize();
    private static final HttpClient HTTP_CLIENT = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(15))
            .build();
    private static int serverPort = 8000;

    private static String envOrDefault(String key, String fallback) {
        String val = System.getenv(key);
        return (val != null && !val.isBlank()) ? val.trim() : fallback;
    }

    private static Path resolveBaseDir() {
        String prop = System.getProperty("pulse.basedir");
        if (prop != null && !prop.isBlank()) {
            return Path.of(prop).toAbsolutePath().normalize();
        }
        return Path.of("").toAbsolutePath().normalize();
    }

    private static String detectLanIp() {
        try (DatagramSocket socket = new DatagramSocket()) {
            socket.connect(InetAddress.getByName("8.8.8.8"), 80);
            return socket.getLocalAddress().getHostAddress();
        } catch (Exception e) {
            return null;
        }
    }

    public static void main(String[] args) throws IOException {
        String envPort = System.getenv("PORT");
        if (envPort != null && !envPort.isBlank()) {
            try {
                serverPort = Integer.parseInt(envPort.trim());
            } catch (NumberFormatException ignored) {
            }
        }
        String host = envOrDefault("HOST", "0.0.0.0");

        HttpServer server = HttpServer.create(new InetSocketAddress(host, serverPort), 0);
        server.setExecutor(Executors.newCachedThreadPool());

        server.createContext("/api/health", PulseServer::handleHealth);
        server.createContext("/api/models", PulseServer::handleModels);
        server.createContext("/api/image", PulseServer::handleImage);
        server.createContext("/api/transcribe", PulseServer::handleTranscribe);
        server.createContext("/api/fusion", PulseServer::handleFusion);
        server.createContext("/api/chat", PulseServer::handleChat);
        server.createContext("/", PulseServer::handleStatic);

        server.start();
        String lanIp = detectLanIp();
        System.out.println("Pulse AI Pro running at http://127.0.0.1:" + serverPort);
        if (lanIp != null && "0.0.0.0".equals(host)) {
            System.out.println("LAN Access (same Wi-Fi): http://" + lanIp + ":" + serverPort);
        }
        System.out.println("Default model: " + DEFAULT_MODEL + " | Base URL: " + BASE_URL);
        System.out.println("Static dir: " + STATIC_DIR);
    }

    private static void handleFusion(HttpExchange exchange) throws IOException {
        if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJson(exchange, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }
        String body;
        try (InputStream in = exchange.getRequestBody()) {
            body = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
        Object parsed;
        try {
            parsed = new JsonParser(body).parseValue();
        } catch (IllegalArgumentException e) {
            sendJson(exchange, 400, "{\"error\":\"Invalid JSON payload\"}");
            return;
        }
        if (!(parsed instanceof Map<?, ?> map)) {
            sendJson(exchange, 400, "{\"error\":\"JSON body must be an object\"}");
            return;
        }
        List<Map<String, Object>> messages = new ArrayList<>();
        if (map.get("messages") instanceof List<?> list) {
            for (Object item : list) {
                if (item instanceof Map<?, ?> m
                        && m.get("role") instanceof String role
                        && m.get("content") instanceof String content
                        && !content.isBlank()) {
                    Map<String, Object> entry = new LinkedHashMap<>();
                    entry.put("role", role);
                    entry.put("content", content);
                    messages.add(entry);
                }
            }
        }
        if (messages.isEmpty()) {
            sendJson(exchange, 400, "{\"error\":\"No valid messages to send.\"}");
            return;
        }

        boolean webSearch = Boolean.TRUE.equals(map.get("webSearch"));
        String openaiKey = map.get("openaiKey") instanceof String s ? s.trim() : "";
        String anthropicKey = map.get("anthropicKey") instanceof String s ? s.trim() : "";
        String geminiKey = map.get("geminiKey") instanceof String s && !s.isBlank() ? s.trim() : GEMINI_API_KEY;

        // Run active providers in parallel
        var pool = Executors.newCachedThreadPool();
        try {
            var fGroq = pool.submit(() -> callOpenAiCompatSync(
                    BASE_URL + "/chat/completions", API_KEY, "openai/gpt-oss-120b",
                    messages, webSearch, false, "low", null, "Groq"
            ));
            var fGemini = !geminiKey.isBlank()
                    ? pool.submit(() -> callOpenAiCompatSync(
                            "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
                            geminiKey, "gemini-3.5-flash-lite", messages, false, false, null, null, "Gemini"
                    ))
                    : null;
            var fOpenAi = !openaiKey.isBlank()
                    ? pool.submit(() -> callOpenAiCompatSync(
                            "https://api.openai.com/v1/chat/completions",
                            openaiKey, "gpt-4o-mini", messages, false, false, null, null, "OpenAI"
                    ))
                    : null;

            List<Map<String, String>> answers = new ArrayList<>();
            String[] labels = {"Groq GPT OSS 120B", "Gemini 3.5 Flash-Lite", "OpenAI GPT-4o mini"};
            var futures = new java.util.concurrent.Future[]{fGroq, fGemini, fOpenAi};
            for (int i = 0; i < futures.length; i++) {
                if (futures[i] == null) continue;
                try {
                    String txt = (String) futures[i].get(28, java.util.concurrent.TimeUnit.SECONDS);
                    if (txt != null && !txt.isBlank()) {
                        Map<String, String> a = new LinkedHashMap<>();
                        a.put("source", labels[i]);
                        a.put("text", txt);
                        answers.add(a);
                    }
                } catch (Exception ignored) {
                }
            }

            // Suppress unused warning cleanly when anthropicKey is supplied
            if (!anthropicKey.isBlank() && !anthropicKey.contains("...")) {
                try {
                    String claudeTxt = callAnthropicSync(anthropicKey, "claude-sonnet-4-5", messages);
                    if (claudeTxt != null && !claudeTxt.isBlank()) {
                        Map<String, String> a = new LinkedHashMap<>();
                        a.put("source", "Claude Sonnet 4.5");
                        a.put("text", claudeTxt);
                        answers.add(a);
                    }
                } catch (Exception ignored) {
                }
            }

            if (answers.isEmpty()) {
                sendJson(exchange, 500, "{\"error\":\"No active AI provider returned an answer.\"}");
                return;
            }
            if (answers.size() == 1) {
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("reply", answers.get(0).get("text"));
                out.put("reasoning", "Single active source answered: " + answers.get(0).get("source"));
                out.put("model", "fusion");
                out.put("sources", List.of(answers.get(0).get("source")));
                out.put("webSearch", webSearch);
                out.put("codeInterpreter", false);
                sendJson(exchange, 200, toJson(out));
                return;
            }

            // Synthesize the single BEST combined answer
            StringBuilder judgePrompt = new StringBuilder();
            judgePrompt.append("You received answers from multiple AI models to the user's question. ")
                    .append("Synthesize the SINGLE best, most accurate, clearest, and most helpful final answer. ")
                    .append("Do not mention that you compared models unless useful; just give the best final response.\n\n");
            String lastUser = "";
            for (int i = messages.size() - 1; i >= 0; i--) {
                if ("user".equals(messages.get(i).get("role"))) {
                    lastUser = String.valueOf(messages.get(i).get("content"));
                    break;
                }
            }
            judgePrompt.append("User question: ").append(lastUser).append("\n\n");
            List<String> usedSources = new ArrayList<>();
            for (Map<String, String> a : answers) {
                usedSources.add(a.get("source"));
                judgePrompt.append("=== ").append(a.get("source")).append(" ===\n")
                        .append(a.get("text")).append("\n\n");
            }

            List<Map<String, Object>> judgeMsgs = new ArrayList<>();
            Map<String, Object> jm = new LinkedHashMap<>();
            jm.put("role", "user");
            jm.put("content", judgePrompt.toString());
            judgeMsgs.add(jm);

            String synthesized = null;
            try {
                synthesized = callOpenAiCompatSync(
                        BASE_URL + "/chat/completions", API_KEY, "openai/gpt-oss-20b",
                        judgeMsgs, false, false, "low", null, "Groq"
                );
            } catch (Exception ignored) {
                if (!geminiKey.isBlank()) {
                    try {
                        synthesized = callOpenAiCompatSync(
                                "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
                                geminiKey, "gemini-3.5-flash-lite", judgeMsgs, false, false, null, null, "Gemini"
                        );
                    } catch (Exception ignored2) {}
                }
            }

            String finalReply = (synthesized != null && !synthesized.isBlank())
                    ? synthesized
                    : answers.get(0).get("text");

            StringBuilder reasoningLog = new StringBuilder("Synthesized from " + String.join(" + ", usedSources) + "\n\n");
            for (Map<String, String> a : answers) {
                reasoningLog.append("── ").append(a.get("source")).append(" ──\n")
                        .append(a.get("text")).append("\n\n");
            }

            Map<String, Object> out = new LinkedHashMap<>();
            out.put("reply", finalReply);
            out.put("reasoning", reasoningLog.toString().trim());
            out.put("model", "fusion");
            out.put("sources", usedSources);
            out.put("webSearch", webSearch);
            out.put("codeInterpreter", false);
            sendJson(exchange, 200, toJson(out));
        } finally {
            pool.shutdownNow();
        }
    }

    private static String callOpenAiCompatSync(
            String endpoint, String key, String model,
            List<Map<String, Object>> messages,
            boolean webSearch, boolean codeInterpreter,
            String reasoningEffort, Double temperature,
            String providerName
    ) throws Exception {
        String bodyStr = endpoint.contains("groq.com")
                ? buildCompletionPayload(messages, model, webSearch, codeInterpreter, reasoningEffort, temperature)
                : toJson(Map.of("model", model, "messages", messages));
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(endpoint))
                .timeout(Duration.ofSeconds(25))
                .header("Content-Type", "application/json")
                .header("Authorization", "Bearer " + key)
                .POST(HttpRequest.BodyPublishers.ofString(bodyStr, StandardCharsets.UTF_8))
                .build();
        HttpResponse<String> resp = HTTP_CLIENT.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            throw new RuntimeException(extractErrorMessage(resp.body(), resp.statusCode(), providerName));
        }
        Map<String, Object> res = extractCompletionResult(resp.body(), model, webSearch, codeInterpreter);
        return String.valueOf(res.get("reply"));
    }

    private static String callAnthropicSync(String key, String model, List<Map<String, Object>> messages) throws Exception {
        List<Map<String, Object>> conv = new ArrayList<>();
        for (Map<String, Object> m : messages) {
            String role = String.valueOf(m.get("role"));
            if ("user".equals(role) || "assistant".equals(role)) {
                conv.add(Map.of("role", role, "content", String.valueOf(m.get("content"))));
            }
        }
        Map<String, Object> body = Map.of("model", model, "max_tokens", 2048, "messages", conv);
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create("https://api.anthropic.com/v1/messages"))
                .timeout(Duration.ofSeconds(25))
                .header("Content-Type", "application/json")
                .header("x-api-key", key)
                .header("anthropic-version", "2023-06-01")
                .POST(HttpRequest.BodyPublishers.ofString(toJson(body), StandardCharsets.UTF_8))
                .build();
        HttpResponse<String> resp = HTTP_CLIENT.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) return null;
        Object parsed = new JsonParser(resp.body()).parseValue();
        StringBuilder sb = new StringBuilder();
        if (parsed instanceof Map<?, ?> root && root.get("content") instanceof List<?> blocks) {
            for (Object bo : blocks) {
                if (bo instanceof Map<?, ?> bm && "text".equals(bm.get("type")) && bm.get("text") instanceof String s) {
                    sb.append(s);
                }
            }
        }
        return sb.toString();
    }

    private static void handleHealth(HttpExchange exchange) throws IOException {
        if (!"GET".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJson(exchange, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }
        String lanIp = detectLanIp();
        String lanIpJson = lanIp != null ? jsonString(lanIp) : "null";
        String lanUrlJson = lanIp != null ? jsonString("http://" + lanIp + ":" + serverPort) : "null";
        String payload = "{"
                + "\"status\":\"ok\""
                + ",\"model\":" + jsonString(DEFAULT_MODEL)
                + ",\"port\":" + serverPort
                + ",\"lanIp\":" + lanIpJson
                + ",\"localUrl\":" + jsonString("http://127.0.0.1:" + serverPort)
                + ",\"lanUrl\":" + lanUrlJson
                + ",\"geminiReady\":" + (!GEMINI_API_KEY.isBlank())
                + ",\"engine\":\"java\""
                + "}";
        sendJson(exchange, 200, payload);
    }

    private static void handleModels(HttpExchange exchange) throws IOException {
        if (!"GET".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJson(exchange, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }
        sendJson(exchange, 200, MODELS_JSON);
    }

    private static void handleTranscribe(HttpExchange exchange) throws IOException {
        if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJson(exchange, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }
        String body;
        try (InputStream in = exchange.getRequestBody()) {
            body = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
        Object parsed;
        try {
            parsed = new JsonParser(body).parseValue();
        } catch (IllegalArgumentException e) {
            sendJson(exchange, 400, "{\"error\":\"Invalid JSON payload\"}");
            return;
        }
        if (!(parsed instanceof Map<?, ?> map)) {
            sendJson(exchange, 400, "{\"error\":\"JSON body must be an object\"}");
            return;
        }
        String audioBase64 = map.get("audioBase64") instanceof String s ? s.trim() : "";
        if (audioBase64.isBlank()) {
            sendJson(exchange, 400, "{\"error\":\"audioBase64 is required.\"}");
            return;
        }
        // Strip data URL prefix if present
        int commaIdx = audioBase64.indexOf(',');
        if (audioBase64.startsWith("data:") && commaIdx > 0) {
            audioBase64 = audioBase64.substring(commaIdx + 1);
        }
        String mimeType = map.get("mimeType") instanceof String m && !m.isBlank() ? m.trim() : "audio/webm";
        String ext = "webm";
        if (mimeType.contains("mp4") || mimeType.contains("m4a")) ext = "mp4";
        else if (mimeType.contains("ogg")) ext = "ogg";
        else if (mimeType.contains("wav")) ext = "wav";

        String language = map.get("language") instanceof String l ? l.trim() : "";

        byte[] audioBytes;
        try {
            audioBytes = Base64.getDecoder().decode(audioBase64);
        } catch (IllegalArgumentException e) {
            sendJson(exchange, 400, "{\"error\":\"Invalid base64 audio\"}");
            return;
        }
        if (audioBytes.length < 400) {
            sendJson(exchange, 200, "{\"text\":\"\",\"language\":\"\"}");
            return;
        }

        try {
            String boundary = "----PulseBoundary" + System.nanoTime();
            ByteArrayOutputStream mp = new ByteArrayOutputStream();
            String nl = "\r\n";

            // model field (whisper-large-v3 gives best auto-detection across English, Hindi & Telugu!)
            mp.write(("--" + boundary + nl
                    + "Content-Disposition: form-data; name=\"model\"" + nl + nl
                    + "whisper-large-v3" + nl).getBytes(StandardCharsets.UTF_8));

            // response_format=verbose_json returns both text and detected language
            mp.write(("--" + boundary + nl
                    + "Content-Disposition: form-data; name=\"response_format\"" + nl + nl
                    + "verbose_json" + nl).getBytes(StandardCharsets.UTF_8));

            // Optional explicit language hint only when user manually chose hi/te/en (NOT auto)
            if (!language.isBlank() && !"auto".equalsIgnoreCase(language)) {
                String iso = language.split("-")[0].toLowerCase();
                mp.write(("--" + boundary + nl
                        + "Content-Disposition: form-data; name=\"language\"" + nl + nl
                        + iso + nl).getBytes(StandardCharsets.UTF_8));
            }

            // audio file part
            mp.write(("--" + boundary + nl
                    + "Content-Disposition: form-data; name=\"file\"; filename=\"speech." + ext + "\"" + nl
                    + "Content-Type: " + mimeType + nl + nl).getBytes(StandardCharsets.UTF_8));
            mp.write(audioBytes);
            mp.write((nl + "--" + boundary + "--" + nl).getBytes(StandardCharsets.UTF_8));

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(BASE_URL + "/audio/transcriptions"))
                    .timeout(Duration.ofSeconds(45))
                    .header("Authorization", "Bearer " + API_KEY)
                    .header("Content-Type", "multipart/form-data; boundary=" + boundary)
                    .POST(HttpRequest.BodyPublishers.ofByteArray(mp.toByteArray()))
                    .build();

            HttpResponse<String> resp = HTTP_CLIENT.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                sendJson(exchange, 500, "{\"error\":" + jsonString("Transcription error: " + extractErrorMessage(resp.body(), resp.statusCode(), "Groq Whisper API")) + "}");
                return;
            }
            Object tParsed = new JsonParser(resp.body()).parseValue();
            String text = "";
            String detectedLang = "";
            if (tParsed instanceof Map<?, ?> tm) {
                if (tm.get("text") instanceof String s) text = s.trim();
                if (tm.get("language") instanceof String l) detectedLang = l.trim();
            }
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("text", text);
            out.put("language", detectedLang);
            sendJson(exchange, 200, toJson(out));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            sendJson(exchange, 500, "{\"error\":\"Transcription interrupted\"}");
        } catch (Exception e) {
            String msg = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
            sendJson(exchange, 500, "{\"error\":" + jsonString("Transcription failed: " + msg) + "}");
        }
    }

    private static void handleImage(HttpExchange exchange) throws IOException {
        if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJson(exchange, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }
        String body;
        try (InputStream in = exchange.getRequestBody()) {
            body = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
        Object parsed;
        try {
            parsed = new JsonParser(body).parseValue();
        } catch (IllegalArgumentException e) {
            sendJson(exchange, 400, "{\"error\":\"Invalid JSON payload\"}");
            return;
        }
        if (!(parsed instanceof Map<?, ?> map)) {
            sendJson(exchange, 400, "{\"error\":\"JSON body must be an object\"}");
            return;
        }
        String prompt = map.get("prompt") instanceof String s ? s.trim() : "";
        if (prompt.isBlank()) {
            sendJson(exchange, 400, "{\"error\":\"Prompt is required.\"}");
            return;
        }
        int width = map.get("width") instanceof Number n1 ? n1.intValue() : 1024;
        int height = map.get("height") instanceof Number n2 ? n2.intValue() : 1024;
        width = Math.max(256, Math.min(1280, width));
        height = Math.max(256, Math.min(1280, height));
        int seed = map.get("seed") instanceof Number n3 ? n3.intValue() : ThreadLocalRandom.current().nextInt(1, 9999999);

        try {
            String encoded = URLEncoder.encode(prompt, StandardCharsets.UTF_8).replace("+", "%20");
            HttpResponse<byte[]> resp = null;
            int usedW = width;
            int usedH = height;
            int usedSeed = seed;
            String[] imgModels = {"sana", ""};

            for (int attempt = 0; attempt < 3; attempt++) {
                String imgModel = attempt < imgModels.length ? imgModels[attempt] : "sana";
                if (attempt > 0) {
                    Thread.sleep(450);
                    usedW = Math.min(width, 768);
                    usedH = Math.min(height, 768);
                    usedSeed = ThreadLocalRandom.current().nextInt(1, 9999999);
                }
                String url = "https://image.pollinations.ai/prompt/" + encoded
                        + "?width=" + usedW + "&height=" + usedH + "&nologo=true&seed=" + usedSeed
                        + (imgModel.isEmpty() ? "" : "&model=" + imgModel);
                HttpRequest req = HttpRequest.newBuilder()
                        .uri(URI.create(url))
                        .timeout(Duration.ofSeconds(45))
                        .header("User-Agent", "PulseAIPro/1.0")
                        .GET()
                        .build();
                try {
                    resp = HTTP_CLIENT.send(req, HttpResponse.BodyHandlers.ofByteArray());
                    if (resp.statusCode() >= 200 && resp.statusCode() < 300) break;
                } catch (Exception ignored) {
                    resp = null;
                }
            }

            if (resp == null || resp.statusCode() < 200 || resp.statusCode() >= 300) {
                int code = resp != null ? resp.statusCode() : 500;
                sendJson(exchange, 500, "{\"error\":\"Image service returned HTTP " + code + ". Please click Retry.\"}");
                return;
            }
            String ctype = resp.headers().firstValue("Content-Type").orElse("image/jpeg").split(";")[0].trim();
            if (!ctype.startsWith("image/")) ctype = "image/jpeg";
            String b64 = Base64.getEncoder().encodeToString(resp.body());

            Map<String, Object> out = new LinkedHashMap<>();
            out.put("dataUrl", "data:" + ctype + ";base64," + b64);
            out.put("mimeType", ctype);
            out.put("prompt", prompt);
            out.put("seed", usedSeed);
            out.put("width", usedW);
            out.put("height", usedH);
            sendJson(exchange, 200, toJson(out));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            sendJson(exchange, 500, "{\"error\":\"Image generation interrupted\"}");
        } catch (Exception e) {
            String msg = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
            sendJson(exchange, 500, "{\"error\":" + jsonString("Image generation failed: " + msg) + "}");
        }
    }

    private static void handleChat(HttpExchange exchange) throws IOException {
        if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJson(exchange, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }

        String body;
        try (InputStream in = exchange.getRequestBody()) {
            body = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }

        if (body.isBlank()) {
            sendJson(exchange, 400, "{\"error\":\"Empty request body\"}");
            return;
        }

        Object parsed;
        try {
            parsed = new JsonParser(body).parseValue();
        } catch (IllegalArgumentException e) {
            sendJson(exchange, 400, "{\"error\":\"Invalid JSON payload\"}");
            return;
        }

        if (!(parsed instanceof Map<?, ?> map)) {
            sendJson(exchange, 400, "{\"error\":\"JSON body must be an object\"}");
            return;
        }

        List<Map<String, Object>> messages = new ArrayList<>();
        Object rawMessages = map.get("messages");
        if (rawMessages instanceof List<?> list) {
            for (Object item : list) {
                if (item instanceof Map<?, ?> m) {
                    Object roleObj = m.get("role");
                    Object contentObj = m.get("content");
                    if (roleObj instanceof String role
                            && (role.equals("system") || role.equals("user") || role.equals("assistant"))) {
                        if (contentObj instanceof String s && !s.isBlank()) {
                            Map<String, Object> entry = new LinkedHashMap<>();
                            entry.put("role", role);
                            entry.put("content", s);
                            messages.add(entry);
                        } else if (contentObj instanceof List<?> parts && !parts.isEmpty()) {
                            Map<String, Object> entry = new LinkedHashMap<>();
                            entry.put("role", role);
                            entry.put("content", parts);
                            messages.add(entry);
                        }
                    }
                }
            }
        } else if (map.get("message") instanceof String single && !single.isBlank()) {
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("role", "user");
            entry.put("content", single.trim());
            messages.add(entry);
        }

        if (messages.isEmpty()) {
            sendJson(exchange, 400, "{\"error\":\"No valid messages to send.\"}");
            return;
        }

        String provider = map.get("provider") instanceof String p ? p.trim().toLowerCase() : "groq";
        String providerApiKey = map.get("providerApiKey") instanceof String k ? k.trim() : "";
        String providerBaseUrl = map.get("providerBaseUrl") instanceof String u ? u.trim() : "";
        String requestedModel = map.get("model") instanceof String s ? s.trim() : DEFAULT_MODEL;

        Double temperature = null;
        if (map.get("temperature") instanceof Number n) {
            double t = n.doubleValue();
            if (t >= 0.0 && t <= 2.0) {
                temperature = t;
            }
        }

        // External BYO-Key providers (Claude / OpenAI / Gemini / Custom or OpenRouter)
        if (!"groq".equals(provider)) {
            handleExternalProvider(exchange, provider, providerApiKey, providerBaseUrl, requestedModel, messages, temperature);
            return;
        }

        String model = VALID_MODELS.contains(requestedModel) ? requestedModel : DEFAULT_MODEL;
        boolean supportsTools = TOOL_MODELS.contains(model);

        boolean webSearch = supportsTools && Boolean.TRUE.equals(map.get("webSearch"));
        boolean codeInterpreter = supportsTools && Boolean.TRUE.equals(map.get("codeInterpreter"));

        String reasoningEffort = null;
        if (REASONING_EFFORT_MODELS.contains(model) && map.get("reasoningEffort") instanceof String eff) {
            if (VALID_EFFORTS.contains(eff.trim().toLowerCase())) {
                reasoningEffort = eff.trim().toLowerCase();
            }
        }

        try {
            // Smart failover chain so rate limits (429) or temporary load (503) don't break chat!
            List<String> attempts = new ArrayList<>();
            attempts.add(model);
            if ("openai/gpt-oss-120b".equals(model)) {
                attempts.add("openai/gpt-oss-20b");
            }

            HttpResponse<String> response = null;
            String usedModel = model;
            boolean usedWeb = webSearch;
            boolean usedCode = codeInterpreter;

            for (String candidate : attempts) {
                boolean cTools = TOOL_MODELS.contains(candidate);
                boolean cWeb = cTools && webSearch;
                boolean cCode = cTools && codeInterpreter;
                String requestJson = buildCompletionPayload(
                        messages, candidate, cWeb, cCode, reasoningEffort, temperature
                );
                HttpRequest request = HttpRequest.newBuilder()
                        .uri(URI.create(BASE_URL + "/chat/completions"))
                        .timeout(Duration.ofSeconds(90))
                        .header("Content-Type", "application/json")
                        .header("Authorization", "Bearer " + API_KEY)
                        .POST(HttpRequest.BodyPublishers.ofString(requestJson, StandardCharsets.UTF_8))
                        .build();

                response = HTTP_CLIENT.send(
                        request,
                        HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8)
                );
                usedModel = candidate;
                usedWeb = cWeb;
                usedCode = cCode;
                if (response.statusCode() >= 200 && response.statusCode() < 300) {
                    break;
                }
                if (response.statusCode() != 429 && response.statusCode() != 503 && response.statusCode() != 502) {
                    break;
                }
            }

            // If Groq hit rate limit (429) on all Groq models, seamlessly fail over to Gemini 3.5 Flash-Lite
            if ((response == null || response.statusCode() == 429 || response.statusCode() == 503)
                    && !GEMINI_API_KEY.isBlank()) {
                Map<String, Object> gBody = new LinkedHashMap<>();
                gBody.put("model", "gemini-3.5-flash-lite");
                gBody.put("messages", messages);
                if (temperature != null) gBody.put("temperature", temperature);
                HttpRequest gReq = HttpRequest.newBuilder()
                        .uri(URI.create("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"))
                        .timeout(Duration.ofSeconds(25))
                        .header("Content-Type", "application/json")
                        .header("Authorization", "Bearer " + GEMINI_API_KEY)
                        .POST(HttpRequest.BodyPublishers.ofString(toJson(gBody), StandardCharsets.UTF_8))
                        .build();
                HttpResponse<String> gResp = HTTP_CLIENT.send(gReq, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
                if (gResp.statusCode() >= 200 && gResp.statusCode() < 300) {
                    Map<String, Object> res = extractCompletionResult(gResp.body(), "gemini-3.5-flash-lite", false, false);
                    res.put("fallbackFrom", model);
                    sendJson(exchange, 200, toJson(res));
                    return;
                }
            }

            int status = response != null ? response.statusCode() : 500;
            String respBody = response != null ? response.body() : "";

            if (status < 200 || status >= 300) {
                String errMsg = extractErrorMessage(respBody, status, "Groq API");
                sendJson(exchange, 500,
                        "{\"error\":" + jsonString("An error occurred during completion: " + errMsg) + "}");
                return;
            }

            Map<String, Object> result = extractCompletionResult(respBody, usedModel, usedWeb, usedCode);
            if (!usedModel.equals(model)) {
                result.put("fallbackFrom", model);
            }
            sendJson(exchange, 200, toJson(result));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            sendJson(exchange, 500,
                    "{\"error\":" + jsonString("An error occurred during completion: Request interrupted") + "}");
        } catch (Exception e) {
            String msg = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
            sendJson(exchange, 500,
                    "{\"error\":" + jsonString("An error occurred during completion: " + msg) + "}");
        }
    }

    private static void handleExternalProvider(
            HttpExchange exchange,
            String provider,
            String clientKey,
            String clientBaseUrl,
            String model,
            List<Map<String, Object>> messages,
            Double temperature
    ) throws IOException {
        try {
            if ("anthropic".equals(provider)) {
                String key = !clientKey.isBlank() ? clientKey : envOrDefault("ANTHROPIC_API_KEY", "");
                if (key.isBlank()) {
                    sendJson(exchange, 400, "{\"error\":\"Anthropic API key required for Claude. Add it in Settings → Providers.\"}");
                    return;
                }
                List<String> sysParts = new ArrayList<>();
                List<Map<String, Object>> conv = new ArrayList<>();
                for (Map<String, Object> m : messages) {
                    String role = String.valueOf(m.get("role"));
                    Object content = m.get("content");
                    if ("system".equals(role) && content instanceof String s) {
                        sysParts.add(s);
                        continue;
                    }
                    if (!"user".equals(role) && !"assistant".equals(role)) continue;
                    if (content instanceof List<?> parts) {
                        List<Map<String, Object>> blocks = new ArrayList<>();
                        for (Object po : parts) {
                            if (po instanceof Map<?, ?> pm) {
                                Object type = pm.get("type");
                                if ("text".equals(type)) {
                                    Map<String, Object> b = new LinkedHashMap<>();
                                    b.put("type", "text");
                                    b.put("text", String.valueOf(pm.get("text")));
                                    blocks.add(b);
                                } else if ("image_url".equals(type) && pm.get("image_url") instanceof Map<?, ?> im) {
                                    String url = String.valueOf(im.get("url"));
                                    int idx = url.indexOf(";base64,");
                                    if (url.startsWith("data:") && idx > 5) {
                                        String media = url.substring(5, idx);
                                        String data = url.substring(idx + 8);
                                        Map<String, Object> src = new LinkedHashMap<>();
                                        src.put("type", "base64");
                                        src.put("media_type", media);
                                        src.put("data", data);
                                        Map<String, Object> b = new LinkedHashMap<>();
                                        b.put("type", "image");
                                        b.put("source", src);
                                        blocks.add(b);
                                    }
                                }
                            }
                        }
                        Map<String, Object> entry = new LinkedHashMap<>();
                        entry.put("role", role);
                        entry.put("content", blocks);
                        conv.add(entry);
                    } else {
                        Map<String, Object> entry = new LinkedHashMap<>();
                        entry.put("role", role);
                        entry.put("content", String.valueOf(content));
                        conv.add(entry);
                    }
                }
                Map<String, Object> body = new LinkedHashMap<>();
                body.put("model", model);
                body.put("max_tokens", 4096);
                body.put("messages", conv);
                if (!sysParts.isEmpty()) body.put("system", String.join("\n\n", sysParts));
                if (temperature != null && temperature <= 1.0) body.put("temperature", temperature);

                HttpRequest req = HttpRequest.newBuilder()
                        .uri(URI.create("https://api.anthropic.com/v1/messages"))
                        .timeout(Duration.ofSeconds(120))
                        .header("Content-Type", "application/json")
                        .header("x-api-key", key)
                        .header("anthropic-version", "2023-06-01")
                        .POST(HttpRequest.BodyPublishers.ofString(toJson(body), StandardCharsets.UTF_8))
                        .build();
                HttpResponse<String> resp = HTTP_CLIENT.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
                if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                    sendJson(exchange, 500, "{\"error\":" + jsonString("Anthropic error: " + extractErrorMessage(resp.body(), resp.statusCode(), "Anthropic API")) + "}");
                    return;
                }
                StringBuilder reply = new StringBuilder();
                Map<String, Object> usageOut = null;
                Object parsed = new JsonParser(resp.body()).parseValue();
                if (parsed instanceof Map<?, ?> root) {
                    if (root.get("content") instanceof List<?> blocks) {
                        for (Object bo : blocks) {
                            if (bo instanceof Map<?, ?> bm && "text".equals(bm.get("type")) && bm.get("text") instanceof String s) {
                                reply.append(s);
                            }
                        }
                    }
                    if (root.get("usage") instanceof Map<?, ?> u) {
                        long inTok = u.get("input_tokens") instanceof Number n1 ? n1.longValue() : 0;
                        long outTok = u.get("output_tokens") instanceof Number n2 ? n2.longValue() : 0;
                        usageOut = new LinkedHashMap<>();
                        usageOut.put("promptTokens", inTok);
                        usageOut.put("completionTokens", outTok);
                        usageOut.put("totalTokens", inTok + outTok);
                    }
                }
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("reply", reply.toString());
                out.put("reasoning", null);
                out.put("model", model);
                out.put("webSearch", false);
                out.put("codeInterpreter", false);
                out.put("usage", usageOut);
                sendJson(exchange, 200, toJson(out));
                return;
            }

            // OpenAI / Gemini / Custom (OpenRouter, Astra, any OpenAI-compatible API)
            String key;
            String base;
            switch (provider) {
                case "openai" -> {
                    key = !clientKey.isBlank() ? clientKey : envOrDefault("OPENAI_API_KEY", "");
                    base = "https://api.openai.com/v1";
                }
                case "gemini" -> {
                    key = !clientKey.isBlank() ? clientKey : GEMINI_API_KEY;
                    base = "https://generativelanguage.googleapis.com/v1beta/openai";
                }
                case "custom" -> {
                    key = !clientKey.isBlank() ? clientKey : envOrDefault("CUSTOM_API_KEY", "");
                    base = !clientBaseUrl.isBlank() ? clientBaseUrl : envOrDefault("CUSTOM_BASE_URL", "");
                }
                default -> {
                    sendJson(exchange, 400, "{\"error\":" + jsonString("Unknown provider: " + provider) + "}");
                    return;
                }
            }
            if (key.isBlank()) {
                sendJson(exchange, 400, "{\"error\":" + jsonString("API key required for " + provider + ". Add it in Settings → Providers.") + "}");
                return;
            }
            if (base.isBlank()) {
                sendJson(exchange, 400, "{\"error\":\"Custom Base URL required. Add it in Settings → Providers.\"}");
                return;
            }
            String endpoint = base.replaceAll("/+$", "") + "/chat/completions";
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("model", model);
            body.put("messages", messages);
            if (temperature != null) body.put("temperature", temperature);

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(endpoint))
                    .timeout(Duration.ofSeconds("gemini".equals(provider) ? 18 : 90))
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + key)
                    .POST(HttpRequest.BodyPublishers.ofString(toJson(body), StandardCharsets.UTF_8))
                    .build();
            HttpResponse<String> resp = null;
            try {
                resp = HTTP_CLIENT.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            } catch (Exception firstErr) {
                resp = null;
            }

            // Smart failover for Gemini 3.8 Flash 503/429/timeout -> Gemini 3.5 Flash-Lite
            if ("gemini".equals(provider)
                    && !"gemini-3.5-flash-lite".equals(model)
                    && (resp == null || resp.statusCode() == 503 || resp.statusCode() == 429 || resp.statusCode() == 404)) {
                Map<String, Object> fbBody = new LinkedHashMap<>();
                fbBody.put("model", "gemini-3.5-flash-lite");
                fbBody.put("messages", messages);
                if (temperature != null) fbBody.put("temperature", temperature);
                HttpRequest fbReq = HttpRequest.newBuilder()
                        .uri(URI.create(endpoint))
                        .timeout(Duration.ofSeconds(25))
                        .header("Content-Type", "application/json")
                        .header("Authorization", "Bearer " + key)
                        .POST(HttpRequest.BodyPublishers.ofString(toJson(fbBody), StandardCharsets.UTF_8))
                        .build();
                HttpResponse<String> fbResp = HTTP_CLIENT.send(fbReq, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
                if (fbResp.statusCode() >= 200 && fbResp.statusCode() < 300) {
                    Map<String, Object> out = extractCompletionResult(fbResp.body(), "gemini-3.5-flash-lite", false, false);
                    out.put("fallbackFrom", model);
                    sendJson(exchange, 200, toJson(out));
                    return;
                }
                resp = fbResp;
            }

            if (resp == null) {
                sendJson(exchange, 500, "{\"error\":" + jsonString(provider + " request timed out. Please try again.") + "}");
                return;
            }
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                sendJson(exchange, 500, "{\"error\":" + jsonString(provider + " error: " + extractErrorMessage(resp.body(), resp.statusCode(), provider + " API")) + "}");
                return;
            }
            sendJson(exchange, 200, toJson(extractCompletionResult(resp.body(), model, false, false)));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            sendJson(exchange, 500, "{\"error\":\"Request interrupted\"}");
        } catch (Exception e) {
            String msg = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
            sendJson(exchange, 500, "{\"error\":" + jsonString("Provider error: " + msg) + "}");
        }
    }

    private static String buildCompletionPayload(
            List<Map<String, Object>> messages,
            String model,
            boolean webSearch,
            boolean codeInterpreter,
            String reasoningEffort,
            Double temperature
    ) {
        List<Map<String, Object>> effective = new ArrayList<>(messages);
        List<Map<String, Object>> tools = new ArrayList<>();

        if (webSearch) {
            Map<String, Object> t = new LinkedHashMap<>();
            t.put("type", "browser_search");
            tools.add(t);
        }
        if (codeInterpreter) {
            Map<String, Object> t = new LinkedHashMap<>();
            t.put("type", "code_interpreter");
            tools.add(t);
        }

        if (!tools.isEmpty()) {
            StringBuilder note = new StringBuilder("Today's date is ").append(LocalDate.now()).append('.');
            if (webSearch) {
                note.append(" Use the browser_search tool when needed to provide up-to-date, accurate answers.");
            }
            if (codeInterpreter) {
                note.append(" Use the code_interpreter tool when exact computation or data analysis helps.");
            }
            String noteText = note.toString();

            if (!effective.isEmpty()
                    && "system".equals(effective.get(0).get("role"))
                    && effective.get(0).get("content") instanceof String existingSys) {
                Map<String, Object> merged = new LinkedHashMap<>();
                merged.put("role", "system");
                merged.put("content", noteText + "\n\n" + existingSys);
                effective.set(0, merged);
            } else {
                Map<String, Object> sys = new LinkedHashMap<>();
                sys.put("role", "system");
                sys.put("content", noteText);
                effective.add(0, sys);
            }
        }

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("messages", effective);
        payload.put("model", model);
        if (!tools.isEmpty()) {
            payload.put("tools", tools);
        }
        if (reasoningEffort != null) {
            payload.put("reasoning_effort", reasoningEffort);
        }
        if (temperature != null) {
            payload.put("temperature", temperature);
        }
        return toJson(payload);
    }

    private static Map<String, Object> extractCompletionResult(
            String respBody, String model, boolean webSearch, boolean codeInterpreter
    ) {
        String reply = "";
        String reasoning = null;
        Map<String, Object> usageOut = null;

        Object parsed = new JsonParser(respBody).parseValue();
        if (parsed instanceof Map<?, ?> root) {
            if (root.get("choices") instanceof List<?> choices && !choices.isEmpty()) {
                if (choices.get(0) instanceof Map<?, ?> choice) {
                    if (choice.get("message") instanceof Map<?, ?> msg) {
                        if (msg.get("content") instanceof String s) {
                            reply = s;
                        }
                        if (msg.get("reasoning") instanceof String r && !r.isBlank()) {
                            reasoning = r;
                        }
                    }
                }
            }
            if (root.get("usage") instanceof Map<?, ?> u) {
                usageOut = new LinkedHashMap<>();
                usageOut.put("promptTokens", u.get("prompt_tokens"));
                usageOut.put("completionTokens", u.get("completion_tokens"));
                usageOut.put("totalTokens", u.get("total_tokens"));
            }
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("reply", reply);
        out.put("reasoning", reasoning);
        out.put("model", model);
        out.put("webSearch", webSearch);
        out.put("codeInterpreter", codeInterpreter);
        out.put("usage", usageOut);
        return out;
    }

    private static String extractErrorMessage(String respBody, int status, String providerLabel) {
        try {
            Object parsed = new JsonParser(respBody).parseValue();
            if (parsed instanceof Map<?, ?> root) {
                Object errObj = root.get("error");
                if (errObj instanceof Map<?, ?> errMap && errMap.get("message") instanceof String msg) {
                    return msg;
                }
                if (errObj instanceof String s) {
                    return s;
                }
            } else if (parsed instanceof List<?> list && !list.isEmpty() && list.get(0) instanceof Map<?, ?> first) {
                Object errObj = first.get("error");
                if (errObj instanceof Map<?, ?> errMap && errMap.get("message") instanceof String msg) {
                    return msg;
                }
            }
        } catch (Exception ignored) {
        }
        return "HTTP " + status + " from " + providerLabel;
    }

    private static void handleStatic(HttpExchange exchange) throws IOException {
        if (!"GET".equalsIgnoreCase(exchange.getRequestMethod())
                && !"HEAD".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJson(exchange, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }

        String rawPath = exchange.getRequestURI().getPath();
        String rel;
        if (rawPath == null || rawPath.isEmpty() || "/".equals(rawPath)) {
            rel = "index.html";
        } else if (rawPath.startsWith("/static/")) {
            rel = rawPath.substring("/static/".length());
        } else {
            rel = rawPath.replaceFirst("^/+", "");
        }

        Path target = STATIC_DIR.resolve(rel).normalize();
        if (!target.startsWith(STATIC_DIR)) {
            sendJson(exchange, 403, "{\"error\":\"Forbidden\"}");
            return;
        }

        if (!Files.isRegularFile(target)) {
            target = STATIC_DIR.resolve("index.html");
            if (!Files.isRegularFile(target)) {
                sendJson(exchange, 404, "{\"error\":\"Not found\"}");
                return;
            }
        }

        byte[] data = Files.readAllBytes(target);
        exchange.getResponseHeaders().set("Content-Type", contentTypeFor(target.getFileName().toString()));
        exchange.sendResponseHeaders(200, "HEAD".equalsIgnoreCase(exchange.getRequestMethod()) ? -1 : data.length);
        if (!"HEAD".equalsIgnoreCase(exchange.getRequestMethod())) {
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(data);
            }
        } else {
            exchange.close();
        }
    }

    private static String contentTypeFor(String filename) {
        String lower = filename.toLowerCase();
        if (lower.endsWith(".html")) return "text/html; charset=utf-8";
        if (lower.endsWith(".css")) return "text/css; charset=utf-8";
        if (lower.endsWith(".js")) return "application/javascript; charset=utf-8";
        if (lower.endsWith(".json")) return "application/json; charset=utf-8";
        if (lower.endsWith(".svg")) return "image/svg+xml; charset=utf-8";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".ico")) return "image/x-icon";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    private static void sendJson(HttpExchange exchange, int status, String json) throws IOException {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        exchange.getResponseHeaders().set("Cache-Control", "no-store");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream out = exchange.getResponseBody()) {
            out.write(bytes);
        }
    }

    private static String toJson(Object value) {
        if (value == null) return "null";
        if (value instanceof Boolean || value instanceof Number) return value.toString();
        if (value instanceof String s) return jsonString(s);
        if (value instanceof Map<?, ?> map) {
            StringBuilder sb = new StringBuilder("{");
            boolean first = true;
            for (Map.Entry<?, ?> e : map.entrySet()) {
                if (!first) sb.append(',');
                first = false;
                sb.append(jsonString(String.valueOf(e.getKey()))).append(':').append(toJson(e.getValue()));
            }
            sb.append('}');
            return sb.toString();
        }
        if (value instanceof List<?> list) {
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < list.size(); i++) {
                if (i > 0) sb.append(',');
                sb.append(toJson(list.get(i)));
            }
            sb.append(']');
            return sb.toString();
        }
        return jsonString(value.toString());
    }

    private static String jsonString(String s) {
        if (s == null) return "\"\"";
        StringBuilder sb = new StringBuilder(s.length() + 16);
        sb.append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"' -> sb.append("\\\"");
                case '\\' -> sb.append("\\\\");
                case '\b' -> sb.append("\\b");
                case '\f' -> sb.append("\\f");
                case '\n' -> sb.append("\\n");
                case '\r' -> sb.append("\\r");
                case '\t' -> sb.append("\\t");
                default -> {
                    if (c < 0x20) {
                        sb.append(String.format("\\u%04x", (int) c));
                    } else {
                        sb.append(c);
                    }
                }
            }
        }
        sb.append('"');
        return sb.toString();
    }

    // Minimal strict JSON parser (zero external dependencies)
    private static final class JsonParser {
        private final String src;
        private int pos;

        JsonParser(String src) {
            this.src = src;
        }

        Object parseValue() {
            skipWhitespace();
            if (pos >= src.length()) throw new IllegalArgumentException("Unexpected end of JSON");
            char c = src.charAt(pos);
            return switch (c) {
                case '{' -> parseObject();
                case '[' -> parseArray();
                case '"' -> parseString();
                case 't' -> parseLiteral("true", Boolean.TRUE);
                case 'f' -> parseLiteral("false", Boolean.FALSE);
                case 'n' -> parseLiteral("null", null);
                default -> {
                    if (c == '-' || (c >= '0' && c <= '9')) yield parseNumber();
                    throw new IllegalArgumentException("Unexpected character: " + c);
                }
            };
        }

        private Map<String, Object> parseObject() {
            pos++;
            Map<String, Object> map = new LinkedHashMap<>();
            skipWhitespace();
            if (pos < src.length() && src.charAt(pos) == '}') {
                pos++;
                return map;
            }
            while (true) {
                skipWhitespace();
                if (pos >= src.length() || src.charAt(pos) != '"') {
                    throw new IllegalArgumentException("Expected string key");
                }
                String key = parseString();
                skipWhitespace();
                if (pos >= src.length() || src.charAt(pos) != ':') {
                    throw new IllegalArgumentException("Expected ':'");
                }
                pos++;
                Object val = parseValue();
                map.put(key, val);
                skipWhitespace();
                if (pos >= src.length()) throw new IllegalArgumentException("Unterminated object");
                char next = src.charAt(pos++);
                if (next == '}') return map;
                if (next != ',') throw new IllegalArgumentException("Expected ',' or '}'");
            }
        }

        private List<Object> parseArray() {
            pos++;
            List<Object> list = new ArrayList<>();
            skipWhitespace();
            if (pos < src.length() && src.charAt(pos) == ']') {
                pos++;
                return list;
            }
            while (true) {
                list.add(parseValue());
                skipWhitespace();
                if (pos >= src.length()) throw new IllegalArgumentException("Unterminated array");
                char next = src.charAt(pos++);
                if (next == ']') return list;
                if (next != ',') throw new IllegalArgumentException("Expected ',' or ']'");
            }
        }

        private String parseString() {
            pos++;
            StringBuilder sb = new StringBuilder();
            while (pos < src.length()) {
                char c = src.charAt(pos++);
                if (c == '"') return sb.toString();
                if (c == '\\') {
                    if (pos >= src.length()) throw new IllegalArgumentException("Unterminated escape");
                    char esc = src.charAt(pos++);
                    switch (esc) {
                        case '"' -> sb.append('"');
                        case '\\' -> sb.append('\\');
                        case '/' -> sb.append('/');
                        case 'b' -> sb.append('\b');
                        case 'f' -> sb.append('\f');
                        case 'n' -> sb.append('\n');
                        case 'r' -> sb.append('\r');
                        case 't' -> sb.append('\t');
                        case 'u' -> {
                            if (pos + 4 > src.length()) throw new IllegalArgumentException("Invalid unicode escape");
                            String hex = src.substring(pos, pos + 4);
                            pos += 4;
                            sb.append((char) Integer.parseInt(hex, 16));
                        }
                        default -> throw new IllegalArgumentException("Invalid escape: \\" + esc);
                    }
                } else {
                    sb.append(c);
                }
            }
            throw new IllegalArgumentException("Unterminated string");
        }

        private Object parseLiteral(String literal, Object value) {
            if (!src.startsWith(literal, pos)) {
                throw new IllegalArgumentException("Expected " + literal);
            }
            pos += literal.length();
            return value;
        }

        private Number parseNumber() {
            int start = pos;
            if (src.charAt(pos) == '-') pos++;
            while (pos < src.length() && Character.isDigit(src.charAt(pos))) pos++;
            boolean isFloat = false;
            if (pos < src.length() && src.charAt(pos) == '.') {
                isFloat = true;
                pos++;
                while (pos < src.length() && Character.isDigit(src.charAt(pos))) pos++;
            }
            if (pos < src.length() && (src.charAt(pos) == 'e' || src.charAt(pos) == 'E')) {
                isFloat = true;
                pos++;
                if (pos < src.length() && (src.charAt(pos) == '+' || src.charAt(pos) == '-')) pos++;
                while (pos < src.length() && Character.isDigit(src.charAt(pos))) pos++;
            }
            String num = src.substring(start, pos);
            return isFloat ? Double.parseDouble(num) : Long.parseLong(num);
        }

        private void skipWhitespace() {
            while (pos < src.length()) {
                char c = src.charAt(pos);
                if (c == ' ' || c == '\t' || c == '\n' || c == '\r') pos++;
                else break;
            }
        }
    }
}
