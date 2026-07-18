package validator

import (
	"fmt"
	"reflect"
	"strings"

	"github.com/gin-gonic/gin/binding"
	"github.com/go-playground/validator/v10"
)

// Init registers a custom tag name function so that validator uses JSON field names
// in error messages (e.g. "email" instead of "Email").
func Init() {
	if v, ok := binding.Validator.Engine().(*validator.Validate); ok {
		v.RegisterTagNameFunc(func(fld reflect.StructField) string {
			name := strings.SplitN(fld.Tag.Get("json"), ",", 2)[0]
			if name == "-" {
				return ""
			}
			return name
		})
	}
}

// ExtractErrors converts validator.ValidationErrors into a map of field → human-readable error.
func ExtractErrors(err error) map[string]string {
	errs := make(map[string]string)

	var ve validator.ValidationErrors
	if ok := As(err, &ve); !ok {
		return errs
	}

	for _, fe := range ve {
		field := fe.Field()
		errs[field] = humanMessage(fe)
	}
	return errs
}

// As is a thin wrapper around errors.As for use without importing "errors" everywhere.
func As(err error, target interface{}) bool {
	if err == nil {
		return false
	}
	// Use reflection to call errors.As generically
	type asIface interface {
		As(interface{}) bool
	}
	if a, ok := err.(asIface); ok {
		return a.As(target)
	}
	return false
}

func humanMessage(fe validator.FieldError) string {
	switch fe.Tag() {
	case "required":
		return fmt.Sprintf("%s is required", fe.Field())
	case "email":
		return fmt.Sprintf("%s must be a valid email address", fe.Field())
	case "min":
		return fmt.Sprintf("%s must be at least %s characters", fe.Field(), fe.Param())
	case "max":
		return fmt.Sprintf("%s must be at most %s characters", fe.Field(), fe.Param())
	case "oneof":
		return fmt.Sprintf("%s must be one of: %s", fe.Field(), strings.ReplaceAll(fe.Param(), " ", ", "))
	case "e164":
		return fmt.Sprintf("%s must be a valid E.164 phone number (e.g. +628123456789)", fe.Field())
	default:
		return fmt.Sprintf("%s failed validation (%s)", fe.Field(), fe.Tag())
	}
}
