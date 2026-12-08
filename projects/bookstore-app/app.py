"""Online Bookstore Web Application.

This file contains the pages and functions for the bookstore.
It uses Flask for the website and db.py to connect to Oracle.
"""

from datetime import date
from decimal import Decimal, InvalidOperation

from flask import Flask, flash, redirect, render_template, request, url_for

from db import query, query_one, run_transaction

app = Flask(__name__)
app.secret_key = "cs331-group6-bookstore"

SHIPPING_STATUSES = ["Pending", "Shipped", "Delivered"]
PAYMENT_METHODS = ["Credit Card", "Debit Card", "PayPal", "Wallet"]

ORA_MESSAGES = {
    "ORA-00001": "A record with the same key already exists.",
    "ORA-02290": "A CHECK constraint was violated.",
    "ORA-02291": "The referenced record does not exist.",
    "ORA-02292": "This record is still used by another record.",
    "ORA-01400": "A required value is missing.",
    "ORA-12899": "A value is too long for its column.",
}

def db_error(error):
    """Show a readable database error."""
    error_text = str(error)

    for error_code in ORA_MESSAGES:
        if error_code in error_text:
            message = ORA_MESSAGES[error_code]
            return message + " [" + error_code + "]"

    if error_text:
        return error_text.splitlines()[0]

    return "Database error"

def all_customers():
    sql = """
        SELECT Customer_ID, Customer_Name
        FROM CUSTOMER
        ORDER BY Customer_ID
    """
    return query(sql)

def all_categories():
    sql = """
        SELECT Category_ID, Category_Name
        FROM CATEGORY
        ORDER BY Category_Name
    """
    return query(sql)

def all_authors():
    sql = """
        SELECT Author_ID, Author_Name
        FROM AUTHOR
        ORDER BY Author_Name
    """
    return query(sql)

def all_admins():
    sql = """
        SELECT Admin_ID, Admin_Name
        FROM ADMIN
        ORDER BY Admin_ID
    """
    return query(sql)

BOOK_LIST_SQL = """
SELECT b.ISBN, b.Title, b.Edition, b.Price, b.Publication_Year, b.Stock_Quantity,
       (SELECT LISTAGG(a.Author_Name, ', ') WITHIN GROUP (ORDER BY a.Author_Name)
          FROM WRITTEN_BY w
          JOIN AUTHOR a ON a.Author_ID = w.Author_ID
         WHERE w.ISBN = b.ISBN) AS Authors,
       (SELECT LISTAGG(c.Category_Name, ', ') WITHIN GROUP (ORDER BY c.Category_Name)
          FROM BELONGS_TO bt
          JOIN CATEGORY c ON c.Category_ID = bt.Category_ID
         WHERE bt.ISBN = b.ISBN) AS Categories,
       (SELECT ROUND(AVG(r.Rating), 1)
          FROM REVIEW r
         WHERE r.ISBN = b.ISBN) AS Avg_Rating,
       (SELECT COUNT(*)
          FROM REVIEW r
         WHERE r.ISBN = b.ISBN) AS Review_Count
  FROM BOOK b
 WHERE (:q IS NULL
        OR UPPER(b.Title) LIKE '%' || UPPER(:q) || '%'
        OR EXISTS (
            SELECT 1
              FROM WRITTEN_BY w
              JOIN AUTHOR a ON a.Author_ID = w.Author_ID
             WHERE w.ISBN = b.ISBN
               AND UPPER(a.Author_Name) LIKE '%' || UPPER(:q) || '%'
        ))
   AND (:cat IS NULL
        OR EXISTS (
            SELECT 1
              FROM BELONGS_TO bt
             WHERE bt.ISBN = b.ISBN
               AND bt.Category_ID = TO_NUMBER(:cat)
        ))
 ORDER BY b.Title
"""

@app.route("/")
def home():
    return redirect(url_for("books"))

@app.route("/books")
def books():
    search_text = request.args.get("q", "").strip()
    category_id = request.args.get("category", "").strip()

    if search_text == "":
        search_text = None

    if category_id == "":
        category_id = None

    book_rows = query(
        BOOK_LIST_SQL,
        {"q": search_text, "cat": category_id}
    )

    return render_template(
        "books.html",
        books=book_rows,
        categories=all_categories(),
        q=search_text or "",
        cat=category_id or ""
    )

@app.route("/books/<isbn>")
def book_detail(isbn):
    detail_sql = BOOK_LIST_SQL.replace(
        "ORDER BY b.Title",
        "AND b.ISBN = :isbn"
    )

    book_rows = query(
        detail_sql,
        {"q": None, "cat": None, "isbn": isbn}
    )

    if len(book_rows) == 0:
        flash("Book " + isbn + " not found.", "error")
        return redirect(url_for("books"))

    review_sql = """
        SELECT c.Customer_Name, r.Rating, r.Comment_Text
        FROM REVIEW r
        JOIN CUSTOMER c ON c.Customer_ID = r.Customer_ID
        WHERE r.ISBN = :isbn
        ORDER BY r.Rating DESC, c.Customer_Name
    """

    review_rows = query(review_sql, {"isbn": isbn})

    return render_template(
        "book_detail.html",
        book=book_rows[0],
        reviews=review_rows,
        customers=all_customers()
    )

@app.route("/books/<isbn>/review", methods=["POST"])
def add_review(isbn):
    form_data = request.form

    try:
        customer_id = int(form_data["customer_id"])
        rating = int(form_data["rating"])
        comment = form_data.get("comment")

        if comment == "":
            comment = None

        review_sql = """
            INSERT INTO REVIEW (Customer_ID, ISBN, Rating, Comment_Text)
            VALUES (:cid, :isbn, :rating, :txt)
        """

        statements = [
            (
                review_sql,
                {
                    "cid": customer_id,
                    "isbn": isbn,
                    "rating": rating,
                    "txt": comment
                }
            )
        ]

        run_transaction(statements)
        flash("Review added.", "success")

    except Exception as error:
        flash("Review not added: " + db_error(error), "error")

    return redirect(url_for("book_detail", isbn=isbn))

@app.route("/order/new", methods=["GET", "POST"])
def new_order():

    if request.method == "GET":
        book_rows = query(
            BOOK_LIST_SQL,
            {"q": None, "cat": None}
        )

        return render_template(
            "new_order.html",
            customers=all_customers(),
            books=book_rows,
            methods=PAYMENT_METHODS
        )

    form_data = request.form
    order_items = []

    for key in form_data:
        value = form_data[key]

        if key.startswith("qty_") and value.strip() != "":
            quantity = int(value)

            if quantity > 0:
                isbn = key[4:]
                order_items.append((isbn, quantity))

    if len(order_items) == 0:
        flash("Choose at least one book (quantity 1 or more).", "error")
        return redirect(url_for("new_order"))

    try:
        customer_id = int(form_data["customer_id"])

        book_prices = {}

        for isbn, quantity in order_items:
            book_sql = """
                SELECT Price, Stock_Quantity, Title
                FROM BOOK
                WHERE ISBN = :i
            """

            book = query_one(book_sql, {"i": isbn})

            if book is None:
                flash("A selected book was not found.", "error")
                return redirect(url_for("new_order"))

            if quantity > book["stock_quantity"]:
                message = "Not enough stock for '" + book["title"] + "'. "
                message += "Only " + str(book["stock_quantity"]) + " left."
                flash(message, "error")
                return redirect(url_for("new_order"))

            book_prices[isbn] = book["price"]

        total = 0

        for isbn, quantity in order_items:
            total = total + book_prices[isbn] * quantity

        order_id_sql = """
            SELECT NVL(MAX(Order_ID), 0) + 1 AS n
            FROM ORDERS
        """
        payment_id_sql = """
            SELECT NVL(MAX(Payment_ID), 0) + 1 AS n
            FROM PAYMENT
        """

        order_id = query_one(order_id_sql)["n"]
        payment_id = query_one(payment_id_sql)["n"]
        today = date.today()

        order_sql = """
            INSERT INTO ORDERS
                (Order_ID, Order_Date, Shipping_Status, Total_Amount,
                 Customer_ID, Admin_ID)
            VALUES
                (:oid, :d, 'Pending', :total, :cid, NULL)
        """

        statements = [
            (
                order_sql,
                {
                    "oid": order_id,
                    "d": today,
                    "total": total,
                    "cid": customer_id
                }
            )
        ]

        for isbn, quantity in order_items:
            item_sql = """
                INSERT INTO ORDER_ITEM
                    (Order_ID, ISBN, Quantity, Unit_Price)
                VALUES
                    (:oid, :isbn, :q, :p)
            """

            statements.append(
                (
                    item_sql,
                    {
                        "oid": order_id,
                        "isbn": isbn,
                        "q": quantity,
                        "p": book_prices[isbn]
                    }
                )
            )

            stock_sql = """
                UPDATE BOOK
                SET Stock_Quantity = Stock_Quantity - :q
                WHERE ISBN = :isbn
            """

            statements.append(
                (
                    stock_sql,
                    {"q": quantity, "isbn": isbn}
                )
            )

        payment_sql = """
            INSERT INTO PAYMENT
                (Payment_ID, Amount, Method, Payment_Date, Order_ID)
            VALUES
                (:pid, :amt, :m, :d, :oid)
        """

        statements.append(
            (
                payment_sql,
                {
                    "pid": payment_id,
                    "amt": total,
                    "m": form_data["method"],
                    "d": today,
                    "oid": order_id
                }
            )
        )

        run_transaction(statements)

        message = "Order #" + str(order_id) + " placed. "
        message += "Total $" + format(total, ".2f") + ", "
        message += "paid by " + form_data["method"] + "."

        flash(message, "success")

        return redirect(
            url_for("orders", customer_id=customer_id)
        )

    except Exception as error:
        flash("Order not placed: " + db_error(error), "error")
        return redirect(url_for("new_order"))

@app.route("/orders")
def orders():
    customer_id = request.args.get("customer_id", "").strip()

    order_rows = []
    items_by_order = {}
    customer = None

    if customer_id != "":
        customer_id = int(customer_id)

        customer_sql = """
            SELECT *
            FROM CUSTOMER
            WHERE Customer_ID = :c
        """
        customer = query_one(
            customer_sql,
            {"c": customer_id}
        )

        order_sql = """
            SELECT o.Order_ID, o.Order_Date, o.Shipping_Status,
                   o.Total_Amount, p.Method, p.Amount AS Paid, p.Payment_Date
            FROM ORDERS o
            LEFT JOIN PAYMENT p ON p.Order_ID = o.Order_ID
            WHERE o.Customer_ID = :c
            ORDER BY o.Order_ID
        """

        order_rows = query(
            order_sql,
            {"c": customer_id}
        )

        item_sql = """
            SELECT oi.Order_ID, b.Title, oi.Quantity, oi.Unit_Price,
                   oi.Quantity * oi.Unit_Price AS Line_Total
            FROM ORDER_ITEM oi
            JOIN BOOK b ON b.ISBN = oi.ISBN
            JOIN ORDERS o ON o.Order_ID = oi.Order_ID
            WHERE o.Customer_ID = :c
        """

        item_rows = query(
            item_sql,
            {"c": customer_id}
        )

        for item in item_rows:
            order_id = item["order_id"]

            if order_id not in items_by_order:
                items_by_order[order_id] = []

            items_by_order[order_id].append(item)

    return render_template(
        "orders.html",
        customers=all_customers(),
        cid=customer_id,
        customer=customer,
        orders=order_rows,
        items=items_by_order
    )

def parse_book_form(form_data):
    """Read book information from the admin form."""
    title = form_data["title"].strip()

    if form_data.get("edition"):
        edition = int(form_data["edition"])
    else:
        edition = None

    price = Decimal(form_data["price"])

    if form_data.get("year"):
        year = int(form_data["year"])
    else:
        year = None

    stock = int(form_data["stock"])

    book_data = {
        "title": title,
        "edition": edition,
        "price": price,
        "year": year,
        "stock": stock
    }

    return book_data

@app.route("/admin/books")
def admin_books():
    book_rows = query(
        BOOK_LIST_SQL,
        {"q": None, "cat": None}
    )

    return render_template(
        "admin_books.html",
        books=book_rows,
        authors=all_authors(),
        categories=all_categories(),
        admins=all_admins()
    )

@app.route("/admin/books/add", methods=["POST"])
def admin_add_book():
    form_data = request.form

    try:
        book_data = parse_book_form(form_data)
        isbn = form_data["isbn"].strip()
        admin_id = int(form_data["admin_id"])
        author_id = int(form_data["author_id"])
        category_id = int(form_data["category_id"])

        insert_book_sql = """
            INSERT INTO BOOK
                (ISBN, Title, Edition, Price, Publication_Year,
                 Stock_Quantity, Admin_ID)
            VALUES
                (:isbn, :title, :edition, :price, :year, :stock, :aid)
        """

        insert_author_sql = """
            INSERT INTO WRITTEN_BY (ISBN, Author_ID)
            VALUES (:isbn, :a)
        """

        insert_category_sql = """
            INSERT INTO BELONGS_TO (ISBN, Category_ID)
            VALUES (:isbn, :c)
        """

        # All three inserts must succeed together.
        statements = [
            (
                insert_book_sql,
                {
                    "isbn": isbn,
                    "title": book_data["title"],
                    "edition": book_data["edition"],
                    "price": book_data["price"],
                    "year": book_data["year"],
                    "stock": book_data["stock"],
                    "aid": admin_id
                }
            ),
            (
                insert_author_sql,
                {"isbn": isbn, "a": author_id}
            ),
            (
                insert_category_sql,
                {"isbn": isbn, "c": category_id}
            )
        ]

        run_transaction(statements)

        message = "Book '" + book_data["title"] + "' (" + isbn + ") added."
        flash(message, "success")

    except (ValueError, InvalidOperation):
        flash(
            "Book not added: price, stock, edition and year must be numbers.",
            "error"
        )

    except Exception as error:
        flash("Book not added: " + db_error(error), "error")

    return redirect(url_for("admin_books"))

@app.route("/admin/books/<isbn>/edit", methods=["GET", "POST"])
def admin_edit_book(isbn):

    if request.method == "POST":
        try:
            book_data = parse_book_form(request.form)

            update_sql = """
                UPDATE BOOK
                SET Title = :title,
                    Edition = :edition,
                    Price = :price,
                    Publication_Year = :year,
                    Stock_Quantity = :stock
                WHERE ISBN = :isbn
            """

            parameters = {
                "title": book_data["title"],
                "edition": book_data["edition"],
                "price": book_data["price"],
                "year": book_data["year"],
                "stock": book_data["stock"],
                "isbn": isbn
            }

            run_transaction([
                (update_sql, parameters)
            ])

            flash("Book " + isbn + " updated.", "success")
            return redirect(url_for("admin_books"))

        except (ValueError, InvalidOperation):
            flash(
                "Book not updated: price, stock, edition and year must be numbers.",
                "error"
            )

        except Exception as error:
            flash("Book not updated: " + db_error(error), "error")

        return redirect(url_for("admin_edit_book", isbn=isbn))

    # Show the current book information in the edit form.
    book_sql = """
        SELECT *
        FROM BOOK
        WHERE ISBN = :i
    """

    book = query_one(book_sql, {"i": isbn})

    if book is None:
        flash("Book " + isbn + " not found.", "error")
        return redirect(url_for("admin_books"))

    return render_template("edit_book.html", book=book)

@app.route("/admin/books/<isbn>/delete", methods=["POST"])
def admin_delete_book(isbn):
    check_sql = """
        SELECT COUNT(*) AS n
        FROM ORDER_ITEM
        WHERE ISBN = :i
    """

    result = query_one(check_sql, {"i": isbn})
    ordered_count = result["n"]

    if ordered_count > 0:
        message = "Book " + isbn + " cannot be deleted. "
        message += "It appears in " + str(ordered_count) + " order(s). "
        message += "Order history must be kept."

        flash(message, "error")
        return redirect(url_for("admin_books"))

    try:
        delete_review_sql = "DELETE FROM REVIEW WHERE ISBN = :i"
        delete_author_sql = "DELETE FROM WRITTEN_BY WHERE ISBN = :i"
        delete_category_sql = "DELETE FROM BELONGS_TO WHERE ISBN = :i"
        delete_book_sql = "DELETE FROM BOOK WHERE ISBN = :i"

        statements = [
            (delete_review_sql, {"i": isbn}),
            (delete_author_sql, {"i": isbn}),
            (delete_category_sql, {"i": isbn}),
            (delete_book_sql, {"i": isbn})
        ]

        run_transaction(statements)

        flash("Book " + isbn + " deleted.", "success")

    except Exception as error:
        flash("Book not deleted: " + db_error(error), "error")

    return redirect(url_for("admin_books"))

@app.route("/admin/orders")
def admin_orders():
    sql = """
        SELECT o.Order_ID, o.Order_Date, c.Customer_Name,
               o.Total_Amount, o.Shipping_Status, a.Admin_Name, p.Method
        FROM ORDERS o
        JOIN CUSTOMER c ON c.Customer_ID = o.Customer_ID
        LEFT JOIN ADMIN a ON a.Admin_ID = o.Admin_ID
        LEFT JOIN PAYMENT p ON p.Order_ID = o.Order_ID
        ORDER BY o.Order_ID
    """

    order_rows = query(sql)

    return render_template(
        "admin_orders.html",
        orders=order_rows,
        statuses=SHIPPING_STATUSES,
        admins=all_admins()
    )

@app.route("/admin/orders/<int:order_id>/status", methods=["POST"])
def admin_update_status(order_id):
    form_data = request.form

    try:
        status = form_data["status"]
        admin_id = int(form_data["admin_id"])

        update_sql = """
            UPDATE ORDERS
            SET Shipping_Status = :s,
                Admin_ID = :a
            WHERE Order_ID = :o
        """

        parameters = {
            "s": status,
            "a": admin_id,
            "o": order_id
        }

        run_transaction([
            (update_sql, parameters)
        ])

        flash(
            "Order #" + str(order_id) + " is now '" + status + "'.",
            "success"
        )

    except Exception as error:
        flash("Status not changed: " + db_error(error), "error")

    return redirect(url_for("admin_orders"))

REPORTS = [
    (
        "Number of books in each category (GROUP BY)",
        """
        SELECT C.Category_Name, COUNT(BT.ISBN) AS Total_Books
        FROM CATEGORY C
        JOIN BELONGS_TO BT ON C.Category_ID = BT.Category_ID
        GROUP BY C.Category_Name
        """
    ),
    (
        "Customers who wrote more than one review (GROUP BY + HAVING)",
        """
        SELECT C.Customer_Name, COUNT(R.ISBN) AS Total_Reviews
        FROM CUSTOMER C
        JOIN REVIEW R ON C.Customer_ID = R.Customer_ID
        GROUP BY C.Customer_ID, C.Customer_Name
        HAVING COUNT(R.ISBN) > 1
        """
    ),
    (
        "Most expensive book(s) (nested query with ALL)",
        """
        SELECT Title, Price
        FROM BOOK
        WHERE Price >= ALL (SELECT Price FROM BOOK)
        """
    ),
    (
        "Customers who wrote at least one review (nested query with IN)",
        """
        SELECT Customer_Name
        FROM CUSTOMER
        WHERE Customer_ID IN (SELECT Customer_ID FROM REVIEW)
        """
    ),
    (
        "Sales by book (revenue from order items)",
        """
        SELECT B.Title,
               SUM(OI.Quantity) AS Copies_Sold,
               SUM(OI.Quantity * OI.Unit_Price) AS Revenue
        FROM BOOK B
        JOIN ORDER_ITEM OI ON OI.ISBN = B.ISBN
        GROUP BY B.Title
        ORDER BY Revenue DESC
        """
    )
]

@app.route("/reports")
def reports():
    report_results = []

    for report_title, report_sql in REPORTS:
        try:
            rows = query(report_sql)

            result = {
                "title": report_title,
                "sql": report_sql,
                "rows": rows,
                "error": None
            }

            report_results.append(result)

        except Exception as error:
            result = {
                "title": report_title,
                "sql": report_sql,
                "rows": [],
                "error": db_error(error)
            }

            report_results.append(result)

    return render_template(
        "reports.html",
        results=report_results
    )

if __name__ == "__main__":
    from db import get_pool

    get_pool()
    print("Connected to Oracle.")

    app.run(
        host="127.0.0.1",
        port=5000,
        debug=False
    )
