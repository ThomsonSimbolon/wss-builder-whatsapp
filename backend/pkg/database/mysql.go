package database

import (
	"fmt"
	"time"

	"github.com/wss-builder/backend/pkg/config"
	"github.com/wss-builder/backend/pkg/logger"
	"go.uber.org/zap"
	"gorm.io/driver/mysql"
	"gorm.io/gorm"
	gormlogger "gorm.io/gorm/logger"
)

// DB is the global GORM database instance.
var DB *gorm.DB

// Connect initialises the MySQL connection and runs AutoMigrate for all registered models.
func Connect(cfg *config.DBConfig) (*gorm.DB, error) {
	dsn := cfg.DSN()

	gormCfg := &gorm.Config{
		Logger:                 gormlogger.Default.LogMode(gormlogger.Warn),
		PrepareStmt:            true, // Cache prepared statements to reduce MySQL CPU query parsing
		SkipDefaultTransaction: true, // Skip implicit transaction block on single writes for high throughput
	}

	db, err := gorm.Open(mysql.Open(dsn), gormCfg)
	if err != nil {
		return nil, fmt.Errorf("database: failed to connect: %w", err)
	}

	sqlDB, err := db.DB()
	if err != nil {
		return nil, fmt.Errorf("database: failed to get sql.DB: %w", err)
	}

	// Connection pool settings
	sqlDB.SetMaxOpenConns(50)
	sqlDB.SetMaxIdleConns(10)
	sqlDB.SetConnMaxLifetime(time.Hour)

	logger.Info("database: connected to MySQL", zap.String("dsn_host", cfg.Host), zap.String("db", cfg.Name))

	DB = db
	return db, nil
}

// AutoMigrate runs GORM auto-migration for all provided model types.
// Models must be passed as pointers: &User{}, &Device{}, etc.
func AutoMigrate(db *gorm.DB, models ...interface{}) error {
	if err := db.AutoMigrate(models...); err != nil {
		return fmt.Errorf("database: auto-migrate failed: %w", err)
	}
	logger.Info("database: auto-migrate complete")
	return nil
}
