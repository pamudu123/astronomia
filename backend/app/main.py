"""FastAPI application."""

from fastapi import FastAPI

from app import __version__
from app.api import (
    avurudu,
    baby,
    changes,
    chapters,
    charts,
    chat,
    checkout,
    compare,
    feedback,
    first_letters,
    forecast,
    journey,
    kendara,
    marriage,
    meta,
    paid,
    panchanga,
    places,
    porondam,
    reports,
    saved,
    shares,
    timeresolve,
    wedding,
    yearly,
)
from app.config import get_settings
from app.logging import AccessLogMiddleware, configure_logging
from app.security import AccessKeyMiddleware


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging(settings.log_level)
    if settings.environment == "production" and not settings.database_url:
        # Accounts and saved reports must outlive a restart; SQLite on a passing disk would not.
        raise RuntimeError("ASTRONOMIA_DATABASE_URL is required in production")
    if settings.environment == "production" and settings.payment_provider == "mock":
        # It unlocks reports without any money.
        raise RuntimeError("ASTRONOMIA_PAYMENT_PROVIDER=mock is not for production")

    app = FastAPI(
        title="Astronomia API",
        version=__version__,
        description="Hadahan (birth chart) and porondam (marriage matching).",
    )
    if settings.access_key:
        app.add_middleware(AccessKeyMiddleware, key=settings.access_key)
    app.add_middleware(AccessLogMiddleware)
    app.include_router(meta.router)
    app.include_router(places.router)
    app.include_router(timeresolve.router)
    app.include_router(charts.router)
    app.include_router(porondam.router)
    app.include_router(marriage.router)
    app.include_router(forecast.router)
    app.include_router(journey.router)
    app.include_router(changes.router)
    app.include_router(yearly.router)
    app.include_router(panchanga.router)
    app.include_router(avurudu.router)
    app.include_router(wedding.router)
    app.include_router(baby.router)
    app.include_router(first_letters.router)
    app.include_router(kendara.router)
    app.include_router(reports.router)
    app.include_router(shares.router)
    app.include_router(saved.router)
    app.include_router(paid.router)
    app.include_router(checkout.router)
    app.include_router(chapters.router)
    app.include_router(compare.router)
    app.include_router(chat.router)
    app.include_router(feedback.router)
    return app


app = create_app()
