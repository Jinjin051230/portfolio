"""Oracle database connection."""

import getpass
import os

import oracledb

_pool = None

def make_connection_string():
    """Create the address used to connect to Oracle."""

    host = os.environ.get("ORACLE_HOST", "prophet.njit.edu")
    port = int(os.environ.get("ORACLE_PORT", "1521"))

    service = os.environ.get("ORACLE_SERVICE")

    if service:
        connection_string = oracledb.makedsn(
            host,
            port,
            service_name=service
        )
    else:
        sid = os.environ.get("ORACLE_SID", "course")

        connection_string = oracledb.makedsn(
            host,
            port,
            sid=sid
        )

    return connection_string

def get_pool():
    """Connect to Oracle and create a connection pool."""

    global _pool

    if _pool is not None:
        return _pool

    user = os.environ.get("ORACLE_USER")

    if not user:
        user = input("Oracle username (UCID): ").strip()

    connection_string = make_connection_string()

    attempt = 0

    while attempt < 3:
        if attempt == 0:
            password = os.environ.get("ORACLE_PASSWORD")
        else:
            password = None

        if not password:
            password = getpass.getpass(
                "Oracle password for " + user + ": "
            )

        try:
            connection = oracledb.connect(
                user=user,
                password=password,
                dsn=connection_string
            )

            connection.close()

            _pool = oracledb.create_pool(
                user=user,
                password=password,
                dsn=connection_string,
                min=1,
                max=4,
                increment=1
            )

            return _pool

        except oracledb.DatabaseError as error:
            print("Login failed: " + str(error).splitlines()[0])
            attempt = attempt + 1

    raise SystemExit(
        "Could not log in to Oracle. Check your username and password."
    )

def query(sql, parameters=None):
    """Run a SELECT query."""

    connection_pool = get_pool()

    with connection_pool.acquire() as connection:
        with connection.cursor() as cursor:

            if parameters is None:
                parameters = {}

            cursor.execute(sql, parameters)

            column_names = []

            for column in cursor.description:
                column_names.append(column[0].lower())

            rows = cursor.fetchall()

            result = []

            for row in rows:
                row_dictionary = {}

                for i in range(len(column_names)):
                    column_name = column_names[i]
                    row_dictionary[column_name] = row[i]

                result.append(row_dictionary)

            return result

def query_one(sql, parameters=None):
    """Return only the first row from a SELECT query."""

    rows = query(sql, parameters)

    if len(rows) > 0:
        return rows[0]

    return None

def run_transaction(statements):
    """Run SQL statements in one transaction."""

    connection_pool = get_pool()

    with connection_pool.acquire() as connection:
        try:
            with connection.cursor() as cursor:

                for sql, parameters in statements:

                    if parameters is None:
                        parameters = {}

                    cursor.execute(sql, parameters)

            connection.commit()

        except Exception:
            connection.rollback()

            raise
