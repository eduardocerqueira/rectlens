"""Application logging. Defaults to ERROR; switch with ``RECTLENS_LOG_LEVEL``."""

import logging

from rectlens.config import LogLevel

LOGGER_NAME = "rectlens"
_FORMAT = "%(asctime)s %(levelname)-8s %(name)s: %(message)s"


def get_logger(name: str = "") -> logging.Logger:
    return logging.getLogger(f"{LOGGER_NAME}.{name}" if name else LOGGER_NAME)


def configure_logging(level: LogLevel) -> None:
    """Attach a single stream handler to the ``rectlens`` logger and set its level."""
    logger = get_logger()
    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(logging.Formatter(_FORMAT))
        logger.addHandler(handler)
        logger.propagate = False
    set_log_level(level)


def set_log_level(level: LogLevel) -> None:
    get_logger().setLevel(level)


def get_log_level() -> str:
    return logging.getLevelName(get_logger().level)
