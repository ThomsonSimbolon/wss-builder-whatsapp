// cmd/cleanup-wa-store/main.go
// Removes whatsmeow device store entries that are NOT referenced in the MySQL devices table.
// Run ONCE when WhatsApp reports "Tidak dapat menautkan perangkat" to clear ghost entries.
// Usage: go run ./cmd/cleanup-wa-store
package main

import (
	"bufio"
	"context"
	"database/sql"
	"fmt"
	"log"
	"os"
	"strings"

	_ "github.com/go-sql-driver/mysql"
	"go.mau.fi/whatsmeow/store/sqlstore"
	waLog "go.mau.fi/whatsmeow/util/log"
	"modernc.org/sqlite"
)

func init() {
	sql.Register("sqlite3", &sqlite.Driver{})
	loadDotEnv(".env")
}

// loadDotEnv reads key=value pairs from a .env file into the environment.
func loadDotEnv(path string) {
	f, err := os.Open(path)
	if err != nil {
		return
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		if k, v, ok := strings.Cut(line, "="); ok {
			_ = os.Setenv(strings.TrimSpace(k), strings.TrimSpace(v))
		}
	}
}

func getenv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func main() {
	dbUser := getenv("DB_USER", "root")
	dbPass := getenv("DB_PASSWORD", "")
	dbHost := getenv("DB_HOST", "localhost")
	dbPort := getenv("DB_PORT", "3306")
	dbName := getenv("DB_NAME", "wa_service")

	var dsn string
	if dbPass == "" {
		dsn = fmt.Sprintf("%s@tcp(%s:%s)/%s?parseTime=true", dbUser, dbHost, dbPort, dbName)
	} else {
		dsn = fmt.Sprintf("%s:%s@tcp(%s:%s)/%s?parseTime=true", dbUser, dbPass, dbHost, dbPort, dbName)
	}

	mysqlDB, err := sql.Open("mysql", dsn)
	if err != nil {
		log.Fatalf("open mysql: %v", err)
	}
	defer mysqlDB.Close()

	// Collect valid wa_meow_ids from MySQL (these are the sessions we must KEEP)
	rows, err := mysqlDB.QueryContext(context.Background(),
		"SELECT wa_meow_id FROM devices WHERE wa_meow_id != '' AND deleted_at IS NULL")
	if err != nil {
		log.Fatalf("query mysql: %v", err)
	}
	validIDs := map[string]bool{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err == nil && id != "" {
			validIDs[id] = true
		}
	}
	rows.Close()

	fmt.Printf("Valid wa_meow_ids in MySQL: %v\n\n", validIDs)

	ctx := context.Background()
	container, err := sqlstore.New(ctx, "sqlite3", "file:whatsmeow.db?_pragma=foreign_keys(1)",
		waLog.Stdout("whatsmeow", "ERROR", true))
	if err != nil {
		log.Fatalf("open whatsmeow store: %v", err)
	}

	devices, err := container.GetAllDevices(ctx)
	if err != nil {
		log.Fatalf("get all devices: %v", err)
	}

	fmt.Printf("Found %d device(s) in whatsmeow SQLite store\n", len(devices))

	kept, removed := 0, 0
	for _, dev := range devices {
		jidStr := ""
		if dev.ID != nil {
			jidStr = dev.ID.String()
		}

		if jidStr == "" || !validIDs[jidStr] {
			if err := dev.Delete(ctx); err != nil {
				fmt.Printf("  [WARN]    failed to delete %q: %v\n", jidStr, err)
			} else {
				fmt.Printf("  [DELETED] stale/ghost entry: %q\n", jidStr)
				removed++
			}
		} else {
			fmt.Printf("  [KEPT]    active session: %s\n", jidStr)
			kept++
		}
	}

	fmt.Printf("\nDone — kept %d, removed %d ghost entries.\n", kept, removed)
}
