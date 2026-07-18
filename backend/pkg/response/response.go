package response

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

// Meta holds pagination metadata for list responses.
type Meta struct {
	Page    int   `json:"page"`
	PerPage int   `json:"per_page"`
	Total   int64 `json:"total"`
}

// APIError represents a structured error payload.
type APIError struct {
	Code    string      `json:"code"`
	Message string      `json:"message"`
	Details interface{} `json:"details,omitempty"`
}

// successResponse is the standard success envelope.
type successResponse struct {
	Success bool        `json:"success"`
	Data    interface{} `json:"data"`
	Message string      `json:"message,omitempty"`
	Meta    *Meta       `json:"meta,omitempty"`
}

// errorResponse is the standard error envelope.
type errorResponse struct {
	Success bool     `json:"success"`
	Error   APIError `json:"error"`
}

// Success writes a 200 OK JSON response.
func Success(c *gin.Context, data interface{}) {
	c.JSON(http.StatusOK, successResponse{
		Success: true,
		Data:    data,
	})
}

// SuccessWithMessage writes a 200 OK JSON response with an optional message.
func SuccessWithMessage(c *gin.Context, data interface{}, message string) {
	c.JSON(http.StatusOK, successResponse{
		Success: true,
		Data:    data,
		Message: message,
	})
}

// SuccessList writes a paginated 200 OK JSON response.
func SuccessList(c *gin.Context, data interface{}, meta Meta) {
	c.JSON(http.StatusOK, successResponse{
		Success: true,
		Data:    data,
		Meta:    &meta,
	})
}

// Created writes a 201 Created JSON response.
func Created(c *gin.Context, data interface{}) {
	c.JSON(http.StatusCreated, successResponse{
		Success: true,
		Data:    data,
	})
}

// NoContent writes a 204 No Content response.
func NoContent(c *gin.Context) {
	c.Status(http.StatusNoContent)
}

// Error writes a structured JSON error response.
func Error(c *gin.Context, statusCode int, code string, message string, details ...interface{}) {
	apiErr := APIError{Code: code, Message: message}
	if len(details) > 0 {
		apiErr.Details = details[0]
	}
	c.AbortWithStatusJSON(statusCode, errorResponse{
		Success: false,
		Error:   apiErr,
	})
}

// ValidationError writes a 422 Unprocessable Entity response for input validation failures.
func ValidationError(c *gin.Context, details interface{}) {
	Error(c, http.StatusUnprocessableEntity, "VALIDATION_ERROR", "Validation failed", details)
}

// Unauthorized writes a 401 response.
func Unauthorized(c *gin.Context, message string) {
	Error(c, http.StatusUnauthorized, "UNAUTHORIZED", message)
}

// Forbidden writes a 403 response.
func Forbidden(c *gin.Context, message string) {
	Error(c, http.StatusForbidden, "FORBIDDEN", message)
}

// NotFound writes a 404 response.
func NotFound(c *gin.Context, resource string) {
	Error(c, http.StatusNotFound, "NOT_FOUND", resource+" not found")
}

// InternalError writes a 500 response. Does NOT expose internal error details to client.
func InternalError(c *gin.Context) {
	Error(c, http.StatusInternalServerError, "INTERNAL_ERROR", "An unexpected error occurred")
}

// Conflict writes a 409 response.
func Conflict(c *gin.Context, message string) {
	Error(c, http.StatusConflict, "CONFLICT", message)
}

// BadRequest writes a 400 response.
func BadRequest(c *gin.Context, message string) {
	Error(c, http.StatusBadRequest, "BAD_REQUEST", message)
}
