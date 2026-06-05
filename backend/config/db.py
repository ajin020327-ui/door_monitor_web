from __future__ import annotations

from contextlib import contextmanager

import pymysql
from pymysql.cursors import DictCursor


class DatabaseConfigError(RuntimeError):
    pass


class Database:
    def __init__(self, app=None):
        self.app = app

    def init_app(self, app):
        self.app = app

    def _params(self):
        params = {
            "host": self.app.config.get("DB_HOST"),
            "port": self.app.config.get("DB_PORT"),
            "user": self.app.config.get("DB_USER"),
            "password": self.app.config.get("DB_PASSWORD"),
            "database": self.app.config.get("DB_NAME"),
            "charset": "utf8mb4",
            "cursorclass": DictCursor,
            "autocommit": False,
            "connect_timeout": int(self.app.config.get("DB_CONNECT_TIMEOUT", 5)),
            "read_timeout": int(self.app.config.get("DB_READ_TIMEOUT", 30)),
            "write_timeout": int(self.app.config.get("DB_WRITE_TIMEOUT", 30)),
        }
        if not all([params["host"], params["user"], params["database"]]):
            raise DatabaseConfigError("数据库配置未设置")
        return params

    def connect(self):
        return pymysql.connect(**self._params())

    @contextmanager
    def connection(self):
        conn = self.connect()
        try:
            yield conn
        finally:
            conn.close()

    @contextmanager
    def transaction(self):
        conn = self.connect()
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()


db = Database()
