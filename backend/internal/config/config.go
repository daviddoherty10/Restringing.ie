package config

import (
	"encoding/hex"
	"errors"
	"net"
	"net/url"
	"os"
	"regexp"
	"strings"
)

type Config struct {
	RacketPaymentProvider      string
	RequireOnlinePayment       bool
	AutomaticBookingRefunds    bool
	RacketStripeKey            string
	RacketStripeWebhook        string
	RacketStripeAccountWebhook string
	JobSMSProvider             string
	JobSMSAccountSID           string
	JobSMSServiceSID           string
	JobSMSKey                  string
	JobSMSSecret               string
	JobSMSAuthToken            string
	EnforceLegal               bool
	EnforceTrader              bool
	APIAddr                    string
	DatabaseURL                string
	FrontendOrigin             string
	SMSProvider                string
	TwilioServiceSID           string
	TwilioUsername             string
	TwilioPassword             string
	AuthRateKey                []byte
	AuthCallingCodes           []string
	AuthTrustedProxies         []*net.IPNet
	BillingProvider            string
	StripeSecretKey            string
	StripePriceID              string
	StripeWebhookSecret        string
	AuthCookieSecure           bool
}

func Load() (Config, error) {
	onlineFlag := os.Getenv("BOOKING_REQUIRE_ONLINE_PAYMENT")
	if onlineFlag != "" && onlineFlag != "false" && onlineFlag != "true" {
		return Config{}, errors.New("BOOKING_REQUIRE_ONLINE_PAYMENT must be true or false")
	}
	traderFlag := os.Getenv("TRADER_VERIFICATION_ENFORCEMENT")
	if traderFlag != "" && traderFlag != "false" && traderFlag != "true" {
		return Config{}, errors.New("TRADER_VERIFICATION_ENFORCEMENT must be true or false")
	}
	legalFlag := os.Getenv("BOOKING_LEGAL_ENFORCEMENT")
	if legalFlag != "" && legalFlag != "false" && legalFlag != "true" {
		return Config{}, errors.New("BOOKING_LEGAL_ENFORCEMENT must be true or false")
	}
	cfg := Config{EnforceTrader: traderFlag == "true", EnforceLegal: legalFlag == "true",
		RequireOnlinePayment: onlineFlag == "true",
		APIAddr:              os.Getenv("API_ADDR"),
		DatabaseURL:          os.Getenv("DATABASE_URL"),
		FrontendOrigin:       os.Getenv("FRONTEND_ORIGIN"),
	}

	if cfg.APIAddr == "" {
		cfg.APIAddr = ":8081"
	}

	if cfg.DatabaseURL == "" {
		return Config{}, errors.New("DATABASE_URL is required")
	}
	if cfg.FrontendOrigin == "" {
		cfg.FrontendOrigin = "http://localhost:5173"
	}
	origin, err := url.Parse(cfg.FrontendOrigin)
	if err != nil || (origin.Scheme != "http" && origin.Scheme != "https") || origin.Host == "" || origin.User != nil || origin.Path != "" || origin.RawQuery != "" || origin.Fragment != "" {
		return Config{}, errors.New("FRONTEND_ORIGIN must be an exact HTTP(S) origin without a path")
	}

	cfg.AuthCookieSecure = origin.Scheme == "https"
	if !cfg.AuthCookieSecure && origin.Hostname() != "localhost" && origin.Hostname() != "127.0.0.1" && origin.Hostname() != "::1" {
		return Config{}, errors.New("FRONTEND_ORIGIN requires HTTPS outside loopback development")
	}
	cfg.SMSProvider = os.Getenv("AUTH_SMS_PROVIDER")
	if cfg.SMSProvider != "" && cfg.SMSProvider != "twilio" {
		return Config{}, errors.New("AUTH_SMS_PROVIDER must be twilio or empty (disabled)")
	}
	cfg.AuthCallingCodes = []string{"+353", "+44"}
	if v := os.Getenv("AUTH_ALLOWED_CALLING_CODES"); v != "" {
		cfg.AuthCallingCodes = strings.Split(v, ",")
	}
	for i, code := range cfg.AuthCallingCodes {
		code = strings.TrimSpace(code)
		if !regexp.MustCompile(`^\+[1-9][0-9]{0,2}$`).MatchString(code) {
			return Config{}, errors.New("AUTH_ALLOWED_CALLING_CODES must contain comma-separated international calling codes")
		}
		cfg.AuthCallingCodes[i] = code
	}
	if cfg.SMSProvider == "twilio" {
		cfg.TwilioServiceSID = os.Getenv("TWILIO_VERIFY_SERVICE_SID")
		cfg.TwilioUsername = os.Getenv("TWILIO_API_KEY_SID")
		cfg.TwilioPassword = os.Getenv("TWILIO_API_KEY_SECRET")
		if !regexp.MustCompile(`^VA[0-9a-fA-F]{32}$`).MatchString(cfg.TwilioServiceSID) || !regexp.MustCompile(`^SK[0-9a-fA-F]{32}$`).MatchString(cfg.TwilioUsername) || cfg.TwilioPassword == "" {
			return Config{}, errors.New("Twilio requires a valid TWILIO_VERIFY_SERVICE_SID, TWILIO_API_KEY_SID and TWILIO_API_KEY_SECRET")
		}
		cfg.AuthRateKey, err = hex.DecodeString(os.Getenv("AUTH_RATE_LIMIT_KEY"))
		if err != nil || len(cfg.AuthRateKey) < 32 {
			return Config{}, errors.New("AUTH_RATE_LIMIT_KEY requires at least 32 random bytes encoded as hex")
		}
	}
	if v := os.Getenv("AUTH_TRUSTED_PROXY_CIDRS"); v != "" {
		for _, raw := range strings.Split(v, ",") {
			_, network, err := net.ParseCIDR(strings.TrimSpace(raw))
			if err != nil || network.String() == "0.0.0.0/0" || network.String() == "::/0" {
				return Config{}, errors.New("AUTH_TRUSTED_PROXY_CIDRS requires explicit proxy networks, never all addresses")
			}
			cfg.AuthTrustedProxies = append(cfg.AuthTrustedProxies, network)
		}
	}
	cfg.BillingProvider = os.Getenv("BILLING_PROVIDER")
	if cfg.BillingProvider != "" && cfg.BillingProvider != "stripe" {
		return Config{}, errors.New("BILLING_PROVIDER must be stripe or empty (disabled)")
	}
	if cfg.BillingProvider == "stripe" {
		cfg.StripeSecretKey = os.Getenv("STRIPE_SECRET_KEY")
		cfg.StripePriceID = os.Getenv("STRIPE_MONTHLY_PRICE_ID")
		cfg.StripeWebhookSecret = os.Getenv("STRIPE_WEBHOOK_SECRET")
		if !regexp.MustCompile(`^sk_(test|live)_[A-Za-z0-9]+$`).MatchString(cfg.StripeSecretKey) || !regexp.MustCompile(`^price_[A-Za-z0-9]+$`).MatchString(cfg.StripePriceID) || !regexp.MustCompile(`^whsec_[A-Za-z0-9]+$`).MatchString(cfg.StripeWebhookSecret) {
			return Config{}, errors.New("Stripe billing requires STRIPE_SECRET_KEY, STRIPE_MONTHLY_PRICE_ID and STRIPE_WEBHOOK_SECRET")
		}
	}
	cfg.RacketPaymentProvider = os.Getenv("RACKET_PAYMENTS_PROVIDER")
	if cfg.RacketPaymentProvider != "" && cfg.RacketPaymentProvider != "stripe" {
		return Config{}, errors.New("RACKET_PAYMENTS_PROVIDER must be stripe or empty")
	}
	if cfg.RacketPaymentProvider == "stripe" {
		cfg.RacketStripeKey = os.Getenv("RACKET_STRIPE_KEY")
		cfg.RacketStripeWebhook = os.Getenv("RACKET_STRIPE_WEBHOOK_SECRET")
		if !regexp.MustCompile(`^(sk|rk)_(test|live)_[A-Za-z0-9]+$`).MatchString(cfg.RacketStripeKey) || !regexp.MustCompile(`^whsec_[A-Za-z0-9]+$`).MatchString(cfg.RacketStripeWebhook) {
			return Config{}, errors.New("Racket payments require RACKET_STRIPE_KEY and RACKET_STRIPE_WEBHOOK_SECRET")
		}
		cfg.RacketStripeAccountWebhook = os.Getenv("RACKET_STRIPE_ACCOUNT_WEBHOOK_SECRET")
		if cfg.RacketStripeAccountWebhook != "" && !regexp.MustCompile(`^whsec_[A-Za-z0-9]+$`).MatchString(cfg.RacketStripeAccountWebhook) {
			return Config{}, errors.New("RACKET_STRIPE_ACCOUNT_WEBHOOK_SECRET must be a Stripe webhook signing secret")
		}
	}
	refundFlag := os.Getenv("BOOKING_AUTOMATIC_REFUNDS")
	if refundFlag != "" && refundFlag != "false" && refundFlag != "true" {
		return Config{}, errors.New("BOOKING_AUTOMATIC_REFUNDS must be true or false")
	}
	cfg.AutomaticBookingRefunds = refundFlag == "true"
	if cfg.AutomaticBookingRefunds && cfg.RacketPaymentProvider != "stripe" {
		return Config{}, errors.New("BOOKING_AUTOMATIC_REFUNDS requires Stripe racket payments")
	}
	cfg.JobSMSProvider = os.Getenv("JOB_SMS_PROVIDER")
	if cfg.JobSMSProvider != "" && cfg.JobSMSProvider != "twilio" {
		return Config{}, errors.New("JOB_SMS_PROVIDER must be twilio or empty")
	}
	if cfg.JobSMSProvider == "twilio" {
		cfg.JobSMSAccountSID = os.Getenv("JOB_SMS_ACCOUNT_SID")
		cfg.JobSMSServiceSID = os.Getenv("JOB_SMS_MESSAGING_SERVICE_SID")
		cfg.JobSMSKey = os.Getenv("JOB_SMS_API_KEY_SID")
		cfg.JobSMSSecret = os.Getenv("JOB_SMS_API_KEY_SECRET")
		cfg.JobSMSAuthToken = os.Getenv("JOB_SMS_AUTH_TOKEN")
		if !regexp.MustCompile(`^AC[0-9a-fA-F]{32}$`).MatchString(cfg.JobSMSAccountSID) || !regexp.MustCompile(`^MG[0-9a-fA-F]{32}$`).MatchString(cfg.JobSMSServiceSID) || !regexp.MustCompile(`^SK[0-9a-fA-F]{32}$`).MatchString(cfg.JobSMSKey) || cfg.JobSMSSecret == "" || cfg.JobSMSAuthToken == "" || !cfg.AuthCookieSecure {
			return Config{}, errors.New("Job SMS requires HTTPS FRONTEND_ORIGIN and complete JOB_SMS account, messaging service, API key and webhook auth token settings")
		}
	}
	return cfg, nil
}
