import sqlite3

db_path = 'whatsmeow.db'
conn = sqlite3.connect(db_path)
cursor = conn.cursor()

tables = cursor.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
print('Tables in whatsmeow.db:')
for t in tables:
    print(' -', t[0])

print()

try:
    rows = cursor.execute('SELECT rowid, jid, platform, last_active FROM whatsmeow_device').fetchall()
    print(f'Total devices in whatsmeow_device: {len(rows)}')
    for r in rows:
        print(f'  rowid={r[0]}, jid={r[1] or "(empty - unpaired)"}, platform={r[2]}, last_active={r[3]}')
except Exception as e:
    print('Error reading whatsmeow_device:', e)

conn.close()
