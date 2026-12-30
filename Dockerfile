FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app.py .
COPY pulse_platform ./pulse_platform
COPY static ./static

RUN mkdir -p /app/data

ENV HOST=0.0.0.0
ENV PORT=8000
ENV PULSE_ENV=production
EXPOSE 8000

CMD ["python3", "app.py"]
