# Online Bookstore Web Application (CS331-004 Group 6, Phase III)

A Flask web application that connects to the Group 6 Oracle database built in Phase II.

## Features

| Page | What it does | Tables used | SQL operations |
|---|---|---|---|
| Browse Books | List books with authors, categories, rating; search by title/author; filter by category | BOOK, WRITTEN_BY, AUTHOR, BELONGS_TO, CATEGORY, REVIEW | SELECT (joins, subqueries, LISTAGG, AVG) |
| Book detail | Book info and reviews; customers can write a review | BOOK, REVIEW, CUSTOMER | SELECT, INSERT |
| Place Order | Customer picks books and quantities and pays | ORDERS, ORDER_ITEM, PAYMENT, BOOK | INSERT x3 + UPDATE stock in one transaction |
| My Orders | A customer's order history with items and payment | ORDERS, ORDER_ITEM, PAYMENT, BOOK, CUSTOMER | SELECT (joins) |
| Manage Books (admin) | Add, edit and delete books | BOOK, WRITTEN_BY, BELONGS_TO, REVIEW, ORDER_ITEM | INSERT, UPDATE, DELETE |
| Manage Orders (admin) | Change shipping status and record the handling admin | ORDERS, ADMIN, CUSTOMER, PAYMENT | UPDATE |
| Reports | Runs the Phase II retrieval queries live | all | GROUP BY, HAVING, ALL, IN |

Database constraints are shown to the user when violated (e.g. duplicate ISBN → ORA-00001,
rating outside 1–5 or negative price → ORA-02290), and a book that appears in an order cannot be deleted.

## Run it

1. Connect to the NJIT VPN.
2. Install the packages (once):
   pip3 install flask oracledb

3. Start the app from this folder:
   export ORACLE_USER=your_ucid
   python3 app.py

   It asks for your Oracle password in the terminal (the password is never stored in the code).
4. Open http://127.0.0.1:5000 in a browser.

Connection defaults: host `prophet.njit.edu`, port `1521`, SID `course`.
If your SQL Developer connection uses a different SID, set `ORACLE_SID=...`;
if it uses a service name instead, set `ORACLE_SERVICE=...`.

## Files

- `app.py` – routes and SQL for every page
- `db.py` – Oracle connection pool, query and transaction helpers
- `templates/` – HTML pages (Jinja2)
- `static/style.css` – styling
