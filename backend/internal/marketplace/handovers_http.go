package marketplace

import (
	"net/http"

	"github.com/go-chi/chi/v5"
)

func registerHandoverPublicRoutes(r chi.Router, s *Store) {
	r.Get("/stringers/{stringerID}/handover", wrap(200, func(_ http.ResponseWriter, r *http.Request) (any, error) {
		id := chi.URLParam(r, "stringerID")
		if _, err := s.GetStringer(r.Context(), id); err != nil {
			return nil, err
		}
		return s.handoverOptions(r.Context(), id, false)
	}))
}

func registerHandoverPrivateRoutes(r chi.Router, s *Store) {
	r.Get("/stringers/{stringerID}/manage/handover", wrap(200, func(_ http.ResponseWriter, r *http.Request) (any, error) {
		id := chi.URLParam(r, "stringerID")
		if err := authorize(r.Context(), s.Pool, actor(r), id, true); err != nil {
			return nil, err
		}
		return s.handoverOptions(r.Context(), id, true)
	}))
	r.Put("/stringers/{stringerID}/manage/handover", wrap(200, func(w http.ResponseWriter, r *http.Request) (any, error) {
		var input HandoverSettings
		if err := decode(w, r, &input); err != nil {
			return nil, err
		}
		return s.saveHandoverSettings(r.Context(), actor(r), chi.URLParam(r, "stringerID"), input)
	}))
	r.Post("/stringers/{stringerID}/manage/handover/slots", wrap(201, func(w http.ResponseWriter, r *http.Request) (any, error) {
		var input HandoverSlotInput
		if err := decode(w, r, &input); err != nil {
			return nil, err
		}
		return s.addHandoverSlot(r.Context(), actor(r), chi.URLParam(r, "stringerID"), input)
	}))
	r.Delete("/stringers/{stringerID}/manage/handover/slots/{slotID}", wrap(200, func(_ http.ResponseWriter, r *http.Request) (any, error) {
		slotID := chi.URLParam(r, "slotID")
		if err := identifier(slotID); err != nil {
			return nil, err
		}
		return s.withdrawHandoverSlot(r.Context(), actor(r), chi.URLParam(r, "stringerID"), slotID)
	}))
	r.Get("/orders/{orderID}/handover", wrap(200, func(_ http.ResponseWriter, r *http.Request) (any, error) {
		return s.orderHandovers(r.Context(), actor(r), chi.URLParam(r, "orderID"))
	}))
	r.Put("/orders/{orderID}/handover/collection", wrap(200, func(w http.ResponseWriter, r *http.Request) (any, error) {
		var input CollectionSlotInput
		if err := decode(w, r, &input); err != nil {
			return nil, err
		}
		if err := identifier(input.SlotID); err != nil {
			return nil, err
		}
		err := s.selectCollection(r.Context(), actor(r), chi.URLParam(r, "orderID"), input.SlotID)
		return HandoverResult{OK: err == nil}, err
	}))
}
