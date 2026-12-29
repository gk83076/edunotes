from __future__ import annotations

import logging
import os
import time
from typing import Optional

from fastapi import FastAPI, Response
from prometheus_client import (
    CONTENT_TYPE_LATEST,
    CollectorRegistry,
    Counter,
    Histogram,
    generate_latest,
)
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

logger = logging.getLogger(__name__)

METRICS_REGISTRY = CollectorRegistry(auto_describe=True)

HTTP_REQUESTS_TOTAL = Counter(
    "edunotes_http_requests_total",
    "Total HTTP requests processed by EduNotes API",
    ["method", "path", "status"],
    registry=METRICS_REGISTRY,
)

HTTP_REQUEST_DURATION_SECONDS = Histogram(
    "edunotes_http_request_duration_seconds",
    "HTTP request latency in seconds",
    ["method", "path"],
    buckets=(0.01, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 15.0, 45.0),
    registry=METRICS_REGISTRY,
)

NOTEBOOKS_GENERATED_TOTAL = Counter(
    "edunotes_notebooks_generated_total",
    "Total mathematical notebooks generated",
    ["language", "mode"],
    registry=METRICS_REGISTRY,
)

GUARDRAIL_BLOCKS_TOTAL = Counter(
    "edunotes_guardrail_blocks_total",
    "Total requests blocked by AI safety or legality guardrails",
    ["category"],
    registry=METRICS_REGISTRY,
)

FEEDBACK_SUBMITTED_TOTAL = Counter(
    "edunotes_feedback_submitted_total",
    "Total student feedback submissions",
    ["category", "telegram_delivered"],
    registry=METRICS_REGISTRY,
)

_OTEL_CONFIGURED = False


def record_notebook_generated(language: str, mode: str) -> None:
    NOTEBOOKS_GENERATED_TOTAL.labels(language=language, mode=mode).inc()


def record_guardrail_block(category: str) -> None:
    GUARDRAIL_BLOCKS_TOTAL.labels(category=category).inc()


def record_feedback_submitted(category: str, telegram_delivered: bool) -> None:
    FEEDBACK_SUBMITTED_TOTAL.labels(
        category=category,
        telegram_delivered="true" if telegram_delivered else "false",
    ).inc()


def _normalize_route_path(request: Request) -> str:
    route = request.scope.get("route")
    if route is not None and getattr(route, "path", None):
        return str(route.path)
    path = request.url.path
    if path.startswith("/storage/"):
        return "/storage/{key}"
    return path


class PrometheusMetricsMiddleware(BaseHTTPMiddleware):
    """Records Prometheus request counters and latency histograms across endpoints."""

    async def dispatch(self, request: Request, call_next):
        if request.url.path == "/metrics":
            return await call_next(request)
        start = time.perf_counter()
        status_code = 500
        try:
            response = await call_next(request)
            status_code = response.status_code
            return response
        finally:
            elapsed = max(0.0, time.perf_counter() - start)
            route_path = _normalize_route_path(request)
            HTTP_REQUESTS_TOTAL.labels(
                method=request.method,
                path=route_path,
                status=str(status_code),
            ).inc()
            HTTP_REQUEST_DURATION_SECONDS.labels(
                method=request.method,
                path=route_path,
            ).observe(elapsed)


def metrics_response() -> Response:
    return Response(content=generate_latest(METRICS_REGISTRY), media_type=CONTENT_TYPE_LATEST)


def get_tracer(name: str = "edunotes"):
    from opentelemetry import trace

    return trace.get_tracer(name)


def configure_observability(
    app: FastAPI,
    *,
    service_name: str = "edunotes-api",
    otlp_endpoint: str = "",
) -> None:
    """
    Configures Prometheus `/metrics` endpoint and idempotent OpenTelemetry tracing.
    Exports OTLP HTTP traces automatically when `otlp_endpoint` (or OTEL_EXPORTER_OTLP_ENDPOINT)
    is provided (compatible with Grafana Cloud Free Forever OTLP / OpenTelemetry Collectors).
    """
    global _OTEL_CONFIGURED

    app.add_middleware(PrometheusMetricsMiddleware)

    @app.get("/metrics", include_in_schema=False)
    async def prometheus_metrics():
        return metrics_response()

    try:
        from opentelemetry import trace
        from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
        from opentelemetry.sdk.resources import Resource
        from opentelemetry.sdk.trace import TracerProvider

        if not _OTEL_CONFIGURED:
            resource = Resource.create({"service.name": service_name})
            provider = TracerProvider(resource=resource)
            endpoint = (otlp_endpoint or os.getenv("OTEL_EXPORTER_OTLP_ENDPOINT", "")).strip()
            if endpoint:
                from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
                from opentelemetry.sdk.trace.export import BatchSpanProcessor

                trace_url = endpoint if endpoint.endswith("/v1/traces") else f"{endpoint.rstrip('/')}/v1/traces"
                provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter(endpoint=trace_url)))
                logger.info("Configured OpenTelemetry OTLP exporter to %s", trace_url)
            trace.set_tracer_provider(provider)
            _OTEL_CONFIGURED = True

        FastAPIInstrumentor.instrument_app(app, excluded_urls="/metrics,/api/health")
    except Exception as exc:
        logger.warning("OpenTelemetry instrumentation setup skipped: %s", exc)
