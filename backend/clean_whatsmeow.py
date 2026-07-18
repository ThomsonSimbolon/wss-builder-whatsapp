"""
Script to clean stale (unlinked) entries from whatsmeow.db.
Run ONLY when the backend is stopped.
Safe: it only removes rows where jid is empty (failed/abandoned pairing attempts).
"""
import sqlite3
import shutil
from datetime import datetime

DB_PATH = 'whatsmeow.db'

# Backup first
backup_path = f'whatsmeow_backup_{datetime.now().strftime("%Y%m%d_%H%M%S")}.db'
shutil.copy2(DB_PATH, backup_path)
print(f'Backup created: {backup_path}')

conn = sqlite3.connect(DB_PATH)
cursor = conn.cursor()

# Count current state
total = cursor.execute('SELECT COUNT(*) FROM whatsmeow_device').fetchone()[0]
linked = cursor.execute("SELECT COUNT(*) FROM whatsmeow_device WHERE jid != '' AND jid IS NOT NULL").fetchone()[0]
stale = total - linked

print(f'Total entries:  {total}')
print(f'Linked devices: {linked}')
print(f'Stale entries:  {stale}  (will be removed)')

if stale > 0:
    cursor.execute("DELETE FROM whatsmeow_device WHERE jid = '' OR jid IS NULL")
    conn.commit()
    print(f'Removed {stale} stale entries.')
else:
    print('No stale entries to remove.')

conn.close()
print('Done.')
