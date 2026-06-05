import csv
from io import StringIO


def csv_buffer(rows, headers):
    output = StringIO()
    writer = csv.DictWriter(output, fieldnames=[h["id"] for h in headers])
    writer.writeheader()
    for row in rows:
        writer.writerow(row)
    return output.getvalue()
