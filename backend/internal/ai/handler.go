package ai

import (
	"errors"
	"fmt"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

// Handler handles HTTP requests for AI features
type Handler struct {
	service *Service
}

// NewHandler creates a new AI handler
func NewHandler(service *Service) *Handler {
	return &Handler{
		service: service,
	}
}

// ============================================
// Template Generator Endpoints
// ============================================

// GenerateTemplate handles POST /api/v1/ai/template/generate
func (h *Handler) GenerateTemplate(c *gin.Context) {
	// Get user ID from context (set by auth middleware)
	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error": gin.H{
				"code":    "UNAUTHORIZED",
				"message": "User not authenticated",
			},
		})
		return
	}

	// Parse request body
	var req GenerateTemplateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error": gin.H{
				"code":    "BAD_REQUEST",
				"message": "Invalid request body",
				"details": err.Error(),
			},
		})
		return
	}

	// Validate request
	if err := h.service.ValidateGenerateRequest(&req); err != nil {
		h.handleError(c, err)
		return
	}

	// Generate template
	response, err := h.service.GenerateTemplate(c.Request.Context(), userID.(uint), &req)
	if err != nil {
		h.handleError(c, err)
		return
	}

	// Return response
	c.JSON(http.StatusCreated, gin.H{
		"success": true,
		"data":    response,
	})
}

// ============================================
// Chat Summarizer & Smart Reply Endpoints (Fase P3)
// ============================================

// SummarizeChat handles POST /api/v1/ai/chat/summarize
func (h *Handler) SummarizeChat(c *gin.Context) {
	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error": gin.H{
				"code":    "UNAUTHORIZED",
				"message": "User not authenticated",
			},
		})
		return
	}

	var req ChatSummarizeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error": gin.H{
				"code":    "BAD_REQUEST",
				"message": "Invalid request body",
				"details": err.Error(),
			},
		})
		return
	}

	response, err := h.service.SummarizeChat(c.Request.Context(), userID.(uint), &req)
	if err != nil {
		h.handleError(c, err)
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    response,
	})
}

// GenerateSmartReplies handles POST /api/v1/ai/chat/smart-replies
func (h *Handler) GenerateSmartReplies(c *gin.Context) {
	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error": gin.H{
				"code":    "UNAUTHORIZED",
				"message": "User not authenticated",
			},
		})
		return
	}

	var req SmartReplyRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error": gin.H{
				"code":    "BAD_REQUEST",
				"message": "Invalid request body",
				"details": err.Error(),
			},
		})
		return
	}

	response, err := h.service.GenerateSmartReplies(c.Request.Context(), userID.(uint), &req)
	if err != nil {
		h.handleError(c, err)
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    response,
	})
}

// ============================================
// Quota Endpoints
// ============================================

// GetQuota handles GET /api/v1/ai/quota
func (h *Handler) GetQuota(c *gin.Context) {
	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error": gin.H{
				"code":    "UNAUTHORIZED",
				"message": "User not authenticated",
			},
		})
		return
	}

	response, err := h.service.GetQuota(c.Request.Context(), userID.(uint))
	if err != nil {
		h.handleError(c, err)
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    response,
	})
}

// ============================================
// Admin Endpoints
// ============================================

// GetAllQuotas handles GET /api/v1/admin/ai/quotas
func (h *Handler) GetAllQuotas(c *gin.Context) {
	// Get query params
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))
	search := c.Query("search")

	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 100 {
		limit = 20
	}

	response, err := h.service.GetAllQuotas(c.Request.Context(), page, limit, search)
	if err != nil {
		h.handleError(c, err)
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    response,
	})
}

// GetQuotaByUserID handles GET /api/v1/admin/ai/quotas/:userId
func (h *Handler) GetQuotaByUserID(c *gin.Context) {
	userIDStr := c.Param("userId")
	userID, err := strconv.ParseUint(userIDStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error": gin.H{
				"code":    "BAD_REQUEST",
				"message": "Invalid user ID",
			},
		})
		return
	}

	quota, err := h.service.GetQuota(c.Request.Context(), uint(userID))
	if err != nil {
		h.handleError(c, err)
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    quota,
	})
}

// UpdateQuota handles PUT /api/v1/admin/ai/quotas/:userId
func (h *Handler) UpdateQuota(c *gin.Context) {
	// Get admin ID
	adminID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error": gin.H{
				"code":    "UNAUTHORIZED",
				"message": "User not authenticated",
			},
		})
		return
	}

	// Get user ID from param
	userIDStr := c.Param("userId")
	userID, err := strconv.ParseUint(userIDStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error": gin.H{
				"code":    "BAD_REQUEST",
				"message": "Invalid user ID",
			},
		})
		return
	}

	// Parse request body
	var req UpdateQuotaRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error": gin.H{
				"code":    "BAD_REQUEST",
				"message": "Invalid request body",
				"details": err.Error(),
			},
		})
		return
	}

	// Update quota
	if err := h.service.UpdateQuota(c.Request.Context(), adminID.(uint), uint(userID), &req); err != nil {
		h.handleError(c, err)
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Quota updated successfully",
	})
}

// ResetQuota handles POST /api/v1/admin/ai/quotas/:userId/reset
func (h *Handler) ResetQuota(c *gin.Context) {
	// Get admin ID
	adminID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error": gin.H{
				"code":    "UNAUTHORIZED",
				"message": "User not authenticated",
			},
		})
		return
	}

	// Get user ID from param
	userIDStr := c.Param("userId")
	userID, err := strconv.ParseUint(userIDStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error": gin.H{
				"code":    "BAD_REQUEST",
				"message": "Invalid user ID",
			},
		})
		return
	}

	// Reset quota
	if err := h.service.ResetQuota(c.Request.Context(), adminID.(uint), uint(userID)); err != nil {
		h.handleError(c, err)
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Quota reset successfully",
	})
}

// GetQuotaHistory handles GET /api/v1/admin/ai/quotas/:userId/history
func (h *Handler) GetQuotaHistory(c *gin.Context) {
	// Get user ID from param
	userIDStr := c.Param("userId")
	userID, err := strconv.ParseUint(userIDStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error": gin.H{
				"code":    "BAD_REQUEST",
				"message": "Invalid user ID",
			},
		})
		return
	}

	// Get query params
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))
	startDate := c.Query("start_date")
	endDate := c.Query("end_date")

	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 100 {
		limit = 20
	}

	response, err := h.service.GetQuotaHistory(c.Request.Context(), uint(userID), page, limit, startDate, endDate)
	if err != nil {
		h.handleError(c, err)
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    response,
	})
}

// ============================================
// Error Handling
// ============================================

func (h *Handler) handleError(c *gin.Context, err error) {
	if err == nil {
		return
	}

	// Structured AI errors already carry a stable code, message and HTTP status
	var aiErr *AIError
	if errors.As(err, &aiErr) {
		c.JSON(aiErr.HTTPStatus, gin.H{
			"success": false,
			"error": gin.H{
				"code":    aiErr.Code,
				"message": aiErr.Message,
				"details": aiErr.Details,
			},
		})
		return
	}

	if strings.Contains(err.Error(), "quota") {
		c.JSON(http.StatusTooManyRequests, gin.H{
			"success": false,
			"error": gin.H{
				"code":    ErrQuotaExceeded.Code,
				"message": ErrQuotaExceeded.Message,
			},
		})
		return
	}

	// Anything unmapped is a real defect: log it so it is diagnosable, and tell
	// the client which request it was so support can correlate it with the log.
	requestID := fmt.Sprintf("ai_%d", time.Now().UnixNano())
	log.Printf("[ERROR] Unhandled AI error (request_id=%s, path=%s): %v", requestID, c.FullPath(), err)

	c.JSON(http.StatusInternalServerError, gin.H{
		"success": false,
		"error": gin.H{
			"code":    "INTERNAL_ERROR",
			"message": "An unexpected error occurred. Please contact the administrator with the reference below.",
			"details": gin.H{"request_id": requestID},
		},
	})
}
