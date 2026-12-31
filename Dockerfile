# Production image: the backend under waitress, serving the frontend built in the first stage.
# Base images are pinned by digest; bump the tag and digest together.

FROM node:24.22.3-trixie-slim@sha256:4d00acb4bcc42c454c4eb801526f7ad7f772ea3bd4fd168c5cc2e384abcbb9d4 AS frontend
WORKDIR /src/front
COPY front/package.json front/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY front/ ./
RUN npm run build

FROM python:3.14.11-slim-trixie@sha256:6d1ef73b35eb9aa9e2e268517bc82e2e8ec7a74dbac397b46c70b020331084d0
ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PIP_ROOT_USER_ACTION=ignore
RUN useradd --system --user-group --uid 10001 --no-create-home --home-dir /nonexistent raclotto
WORKDIR /app
COPY requirements.txt ./
RUN pip install -r requirements.txt
COPY alembic.ini ./
COPY back/__init__.py back/
COPY back/migrations back/migrations
COPY back/src back/src
COPY --from=frontend /src/front/build static
# The app's files stay root-owned and read-only to it; only instance/ (database, log) is writable.
RUN python -m compileall -q back \
    && mkdir instance \
    && chown raclotto:raclotto instance
# The version /api/health reports: CI passes the release tag; any other build is dev.
ARG RACLOTTO_VERSION=dev
RUN printf '%s\n' "$RACLOTTO_VERSION" > VERSION
USER raclotto
ENV RACLOTTO_HOST=0.0.0.0 \
    RACLOTTO_PORT=8081 \
    RACLOTTO_DATABASE_URL=sqlite:////app/instance/raclotto.db
EXPOSE 8081
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --start-interval=2s --retries=3 \
    CMD ["python", "-c", "import urllib.request as r; r.urlopen(r.Request('http://127.0.0.1:8081/api/health', headers={'Accept': 'application/json'}), timeout=4)"]
CMD ["python", "-m", "back.src.main"]
