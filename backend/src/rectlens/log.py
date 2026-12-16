"""Application logging.

The log level (``RECTLENS_LOG_LEVEL``, default ERROR, switchable at runtime) decides what
the API prints. Monitoring keeps INFO and above whatever that level is, so its Logs tab
has a history while the terminal stays quiet; at DEBUG it keeps DEBUG too.
"""

import logging

from rectlens.config import LogLevel

LOGGER_NAME = "rectlens"
_FORMAT = "%(asctime)s %(levelname)-8s %(name)s: %(message)s"

# The lowest level the ``rectlens`` logger lets through to its handlers.
RECORDED_LEVEL = logging.INFO


class _ConsoleHandler(logging.StreamHandler):  # type: ignore[type-arg]
    """The handler whose level is the configured log level."""


def get_logger(name: str = "") -> logging.Logger:
    return logging.getLogger(f"{LOGGER_NAME}.{name}" if name else LOGGER_NAME)


def _console() -> logging.Handler:
    logger = get_logger()
    for handler in logger.handlers:
        if isinstance(handler, _ConsoleHandler):
            return handler
    handler = _ConsoleHandler()
    handler.setFormatter(logging.Formatter(_FORMAT))
    logger.addHandler(handler)
    logger.propagate = False
    return handler


def configure_logging(level: LogLevel) -> None:
    """Attach the console handler (once) and apply the level."""
    set_log_level(level)


def set_log_level(level: LogLevel) -> None:
    console = _console()
    console.setLevel(level)
    get_logger().setLevel(min(console.level, RECORDED_LEVEL))


def get_log_level() -> str:
    return logging.getLevelName(_console().level)
