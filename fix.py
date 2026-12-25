import getpass
import os
import sqlite3

from database.db_manager import DB_PATH, hash_password


def reset_admin_password():
    new_password = os.environ.get("ADMIN_PASSWORD") or getpass.getpass(
        "Enter new admin password: "
    )
    if not new_password:
        raise ValueError("Password cannot be empty.")

    conn = sqlite3.connect(DB_PATH)
    try:
        cursor = conn.execute(
            "UPDATE users SET password=? WHERE username='admin'",
            (hash_password(new_password),),
        )
        conn.commit()
        if cursor.rowcount == 0:
            print("No 'admin' user found in database.")
        else:
            print("Fixed admin password.")
    finally:
        conn.close()


if __name__ == "__main__":
    reset_admin_password()

