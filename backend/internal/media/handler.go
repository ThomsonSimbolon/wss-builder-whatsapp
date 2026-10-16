package media

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/wss-builder/backend/pkg/logger"
	"github.com/wss-builder/backend/pkg/response"
	"go.uber.org/zap"
)

// UploadResponse represents the response payload for a media upload.
type UploadResponse struct {
	URL      string `json:"url"`
	Filename string `json:"filename"`
	Mimetype string `json:"mimetype"`
	Size     int64  `json:"size"`
	Type     string `json:"type"` // "image", "document", "audio", "video"
}

// Handler handles media upload endpoints.
type Handler struct {
	uploadDir string
}

// NewHandler creates a new media handler.
func NewHandler(uploadDir string) *Handler {
	if uploadDir == "" {
		uploadDir = "uploads"
	}
	_ = os.MkdirAll(uploadDir, 0755)
	return &Handler{uploadDir: uploadDir}
}

// DetectType categorizes an extension or MIME type into standard media types.
func DetectType(ext, mime string) string {
	ext = strings.ToLower(ext)
	mime = strings.ToLower(mime)

	switch {
	case strings.HasPrefix(mime, "image/") || ext == ".jpg" || ext == ".jpeg" || ext == ".png" || ext == ".webp" || ext == ".gif":
		return "image"
	case strings.HasPrefix(mime, "audio/") || ext == ".mp3" || ext == ".ogg" || ext == ".wav" || ext == ".m4a" || ext == ".aac":
		return "audio"
	case strings.HasPrefix(mime, "video/") || ext == ".mp4" || ext == ".mkv" || ext == ".mov" || ext == ".webm":
		return "video"
	default:
		return "document"
	}
}

// Upload handles multipart file upload.
// @Summary     Upload Media File
// @Description Upload image, document, audio, or video (max 25MB).
// @Tags        media
// @Security    BearerAuth
// @Accept      multipart/form-data
// @Produce     json
// @Success     201 {object} UploadResponse
// @Router      /media/upload [post]
func (h *Handler) Upload(c *gin.Context) {
	file, err := c.FormFile("file")
	if err != nil {
		response.BadRequest(c, "File tidak ditemukan atau format multipart tidak valid")
		return
	}

	// Maximum 25 MB limit
	const maxFileSize = 25 * 1024 * 1024
	if file.Size > maxFileSize {
		response.BadRequest(c, "Ukuran file melebihi batas maksimal 25 MB")
		return
	}

	ext := filepath.Ext(file.Filename)
	contentType := file.Header.Get("Content-Type")
	if contentType == "" || contentType == "application/octet-stream" {
		contentType = http.DetectContentType([]byte(file.Filename))
	}

	mediaType := DetectType(ext, contentType)

	// Generate safe, collision-resistant filename
	randBytes := make([]byte, 4)
	_, _ = rand.Read(randBytes)
	safeFilename := fmt.Sprintf("%d_%s%s", time.Now().Unix(), hex.EncodeToString(randBytes), ext)
	dstPath := filepath.Join(h.uploadDir, safeFilename)

	if err := c.SaveUploadedFile(file, dstPath); err != nil {
		logger.Error("media.handler: failed to save uploaded file", zap.Error(err))
		response.InternalError(c)
		return
	}

	publicURL := "/uploads/" + safeFilename
	response.Created(c, UploadResponse{
		URL:      publicURL,
		Filename: file.Filename,
		Mimetype: contentType,
		Size:     file.Size,
		Type:     mediaType,
	})
}

// RegisterRoutes registers media routes on the router group.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMW gin.HandlerFunc) {
	media := rg.Group("/media", authMW)
	{
		media.POST("/upload", h.Upload)
	}
}
