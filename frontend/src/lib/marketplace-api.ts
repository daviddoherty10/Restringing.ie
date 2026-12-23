import type { components } from './marketplace-contract'

export type BusinessUsage = components['schemas']['BusinessUsage']

type Schemas = components['schemas']
export type GripProduct = Schemas['GripProduct']
export type GripOffering = Schemas['GripOffering']
export type GripStock = Schemas['GripStock']
export type GripFilters = { q?: string; brand?: string; kind?: 'overgrip' | 'replacement_grip'; active?: boolean; grip_product_id?: string; page?: number; page_size?: number }
export type Product = Schemas['Product']
export type Racket = Schemas['Racket']
export type CatalogueVariant = Schemas['CatalogueVariant']
export type CatalogueFilters = SearchFilters & { active?: boolean; verified?: boolean; product_id?: string }
export type Booking = Schemas['Booking']
export type Quote = Schemas['Quote']
export type Order = Schemas['Order']
export type Variant = Schemas['Variant']
export type Service = Schemas['Service']
export type Stringer = Schemas['Stringer']
export type ManagementProfile = Schemas['ManagementProfile']
export type StockLot = Schemas['StockLot']
export type RecommendationRequest = Schemas['RecommendationRequest']
export type OrderStatus = 'placed' | 'accepted' | 'received' | 'in_progress' | 'ready' | 'completed' | 'cancelled'
export type SearchFilters = {
  individual_only?: boolean
  q?: string
  page?: number
  page_size?: number
  sport?: 'tennis' | 'badminton' | 'squash'
  brand?: string
  material?: Variant['material']
  gauge_mm?: number
  county?: string
  variant_id?: string
  status?: OrderStatus
}

export class MarketplaceError extends Error {
  readonly status: number
  readonly code: string
  readonly fields: Record<string, string>
  readonly retryAfterSeconds: number

  constructor(status: number, details?: Schemas['Problem'], retryAfterSeconds = 60) {
    super(details?.message ?? 'The request could not be completed.')
    this.name = 'MarketplaceError'
    this.status = status
    this.retryAfterSeconds = retryAfterSeconds
    this.code = details?.code ?? 'request_failed'
    this.fields = details?.fields ?? {}
  }
}

type ClientOptions = {
  baseURL?: string
  // Prefer the HttpOnly session cookie. This hook is for explicit bearer clients;
  // it does not store tokens or introduce a development authentication bypass.
  getAccessToken?: () => string | undefined
}

export function createMarketplaceClient(options: ClientOptions = {}) {
  const base = (options.baseURL ?? import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8081/api/v1').replace(/\/$/, '')
  const id = encodeURIComponent

  async function request<T>(method: string, path: string, body?: unknown, query?: SearchFilters | CatalogueFilters | GripFilters | Record<string, string>, key?: string, signal?: AbortSignal): Promise<T> {
    const params = new URLSearchParams()
    for (const [name, value] of Object.entries(query ?? {})) {
      if (value !== undefined && value !== '') params.set(name, String(value))
    }
    const suffix = params.size ? `?${params}` : ''
    const headers = new Headers({ Accept: 'application/json' })
    if (body !== undefined) headers.set('Content-Type', 'application/json')
    if (key) headers.set('Idempotency-Key', key)
    const token = options.getAccessToken?.()
    if (token) headers.set('Authorization', `Bearer ${token}`)

    const response = await fetch(`${base}${path}${suffix}`, {
      method, headers, credentials: 'include', signal,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const result: unknown = await response.json().catch(() => null)
    if (!response.ok) {
      const error = (result as { error?: Schemas['Problem'] } | null)?.error
      throw new MarketplaceError(response.status, error, Math.max(1, Math.min(3600, Number(response.headers.get('Retry-After')) || 60)))
    }
    return result as T
  }

  return {
    team:(business:string)=>request<Schemas['Team']>('GET',`/stringers/${id(business)}/team`),
    inviteStaff:(business:string,phone:string)=>request<Schemas['ReadResult']>('POST',`/stringers/${id(business)}/staff-invitations`,{phone_number:phone}),
    staffInvitations:()=>request<Schemas['StaffInvitation'][]>('GET','/me/staff-invitations'),
    acceptStaffInvitation:(invite:string)=>request<Schemas['ReadResult']>('POST',`/me/staff-invitations/${id(invite)}/accept`,{}),
    revokeStaffInvitation:(business:string,invite:string)=>request<Schemas['ReadResult']>('DELETE',`/stringers/${id(business)}/staff-invitations/${id(invite)}`),
    removeStaff:(business:string,user:string)=>request<Schemas['ReadResult']>('DELETE',`/stringers/${id(business)}/team/${id(user)}`),
    notificationPreferences:()=>request<Schemas['NotificationPreferences']>('GET','/me/notification-preferences'),
    saveNotificationPreferences:(enabled:boolean)=>request<Schemas['NotificationPreferences']>('PUT','/me/notification-preferences',{sms_enabled:enabled}),
    saveBusinessImage:(business:string,slot:string,data:string)=>request<Schemas['BusinessImage']>('PUT',`/stringers/${id(business)}/images/${id(slot)}`,{data}),
    deleteBusinessImage:(business:string,slot:string)=>request<Schemas['ReadResult']>('DELETE',`/stringers/${id(business)}/images/${id(slot)}`),
    variantPhotoURL: (variant: string) => `${base}/strings/${id(variant)}/photo`,
    businessImageURL:(business:string,slot:string)=>`${base}/stringers/${id(business)}/images/${id(slot)}`,
    auth: {
      config: () => request<Schemas['AuthConfig']>('GET', '/auth/config'),
      requestCode: (phone: string) => request<Schemas['AuthChallenge']>('POST', '/auth/phone/request', { phone_number: phone }),
      verifyCode: (challengeID: string, code: string) => request<Schemas['Me']>('POST', '/auth/phone/verify', { challenge_id: challengeID, code }),
      logout: () => request<Schemas['LogoutResponse']>('POST', '/auth/logout'),
    },
    accountProfile: () => request<Schemas['AccountProfile']>('GET', '/me/profile'),
    updateAccountProfile: (profile: Schemas['AccountProfile']) => request<Schemas['AccountProfile']>('PUT', '/me/profile', profile),
    me: () => request<Schemas['SessionAccount']>('GET', '/me'),
    myStringers: () => request<Schemas['ManagementProfileList']>('GET', '/me/stringers'),
    grips: (filters: GripFilters = {}) => request<Schemas['GripProductPage']>('GET', '/grips', undefined, filters),
    offeredGrips: (stringerID: string, filters: GripFilters = {}) => request<Schemas['GripOfferingPage']>('GET', `/stringers/${id(stringerID)}/grips`, undefined, filters),
    manageGrips: (stringerID: string, filters: GripFilters = {}) => request<Schemas['GripStockPage']>('GET', `/stringers/${id(stringerID)}/manage/grips`, undefined, filters),
    saveGripOffering: (stringerID: string, productID: string, input: Schemas['GripOfferingInput']) => request<Schemas['GripStock']>('PUT', `/stringers/${id(stringerID)}/grips/${id(productID)}`, input),
    adjustGripStock: (stringerID: string, productID: string, input: Schemas['GripStockInput'], key: string) => request<Schemas['GripMovement']>('POST', `/stringers/${id(stringerID)}/grips/${id(productID)}/stock-events`, input, undefined, key),
    gripMovements: (stringerID: string, productID: string, filters: SearchFilters = {}) => request<Schemas['GripMovementPage']>('GET', `/stringers/${id(stringerID)}/grips/${id(productID)}/stock-events`, undefined, filters),
    strings: (filters: SearchFilters = {}, signal?: AbortSignal) => request<Schemas['VariantPage']>('GET', '/strings', undefined, filters, undefined, signal),
    rackets: (filters: SearchFilters = {}, signal?: AbortSignal) => request<Schemas['RacketPage']>('GET', '/rackets', undefined, filters, undefined, signal),
    stringers: (filters: SearchFilters = {}, signal?: AbortSignal) => request<Schemas['StringerPage']>('GET', '/stringers', undefined, filters, undefined, signal),
    stringer: (stringerID: string) => request<Stringer>('GET', `/stringers/${id(stringerID)}`),
    services: (stringerID: string) => request<Schemas['ServiceList']>('GET', `/stringers/${id(stringerID)}/services`),
    inventory: (stringerID: string, filters: SearchFilters = {}, signal?: AbortSignal) => request<Schemas['VariantPage']>('GET', `/stringers/${id(stringerID)}/inventory`, undefined, filters, undefined, signal),
    hybridInventory: (stringerID: string, racketID: string, component: 'mains'|'crosses', filters: SearchFilters = {}) => request<Schemas['VariantPage']>('GET', `/stringers/${id(stringerID)}/hybrid-inventory`, undefined, { ...filters, ...(racketID ? {racket_model_id: racketID} : {}), component }),
    bookingConfiguration: (stringerID: string, racketID: string, sport?: Variant['sport']) => request<Schemas['BookingOptions']>('GET', `/stringers/${id(stringerID)}/booking-configuration`, undefined, { ...(racketID ? {racket_model_id: racketID} : {}), sport }),
    recommend: (stringerID: string, answers: RecommendationRequest, signal?: AbortSignal) => request<Schemas['Recommendations']>('POST', `/stringers/${id(stringerID)}/recommendations`, answers, undefined, undefined, signal),
    quote: (stringerID: string, booking: Booking, signal?: AbortSignal) => request<Quote>('POST', `/stringers/${id(stringerID)}/quotes`, booking, undefined, undefined, signal),
    // Generate a key once per attempted purchase and reuse it after timeouts.
    complianceHistory:(resourceID:string,kind:'privacy_request'|'trader'|'case',page=1)=>request<Schemas['ComplianceHistory']>('GET',`/admin/compliance-history/${id(resourceID)}`,undefined,{kind,page:String(page),page_size:'50'}),
    financialLedger:(business:string,page=1)=>request<Schemas['FinancialLedger']>('GET',`/stringers/${id(business)}/financial-events`,undefined,{page:String(page),page_size:'50'}),
    recordFinancial:(business:string,input:Schemas['FinancialInput'],key:string)=>request<Schemas['FinancialEvent']>('POST',`/stringers/${id(business)}/financial-events`,input,undefined,key),
    financialReport:(business:string,year:number,quarter:number)=>request<Schemas['FinancialReport']>('GET',`/admin/stringers/${id(business)}/financial-report`,undefined,{year:String(year),quarter:String(quarter)}),
    cases:(admin=false,page=1)=>request<Schemas['CaseList']>('GET',`/${admin?'admin':'me'}/cases`,undefined,{page:String(page),page_size:'50'}),
    submitCase:(input:Schemas['CaseInput'],key:string,publicNotice=false)=>request<Schemas['CaseReceipt']>('POST',publicNotice?'/content-notices':'/me/cases',input,undefined,key),
    actCase:(caseID:string,input:Schemas['CaseAction'],appeal=false)=>request<Schemas['CaseDecision']>(appeal?'POST':'PATCH',appeal?`/cases/${id(caseID)}/review`:`/admin/cases/${id(caseID)}`,input),
    caseDecisions:(business:string)=>request<Schemas['DecisionList']>('GET',`/stringers/${id(business)}/decisions`),
    caseInbox:()=>request<Schemas['CaseInbox']>('GET','/me/case-notifications'),
    trader:(business:string)=>request<Schemas['TraderRecord']>('GET',`/stringers/${id(business)}/trader`),
    traderQueue:(page=1)=>request<Schemas['TraderList']>('GET','/admin/traders',undefined,{page:String(page),page_size:'50'}),
    submitTrader:(business:string,input:Schemas['TraderSubmission'])=>request<Schemas['TraderRecord']>('PUT',`/stringers/${id(business)}/trader`,input),
    reviewTrader:(business:string,input:Schemas['TraderReview'])=>request<Schemas['TraderRecord']>('PATCH',`/admin/stringers/${id(business)}/trader`,input),
    publicTrader:(business:string)=>request<Schemas['PublicTraderIdentity']|null>('GET',`/stringers/${id(business)}/identity`),
    privacyRequests:(admin=false,page=1)=>request<Schemas['PrivacyList']>('GET',`/${admin?'admin':'me'}/privacy-requests`,undefined,{page:String(page),page_size:'50'}),
    requestPrivacy:(input:Schemas['PrivacyInput'],key:string)=>request<Schemas['PrivacyRequest']>('POST','/me/privacy-requests',input,undefined,key),
    reviewPrivacy:(requestID:string,input:Schemas['PrivacyReview'])=>request<Schemas['PrivacyRequest']>('PATCH',`/admin/privacy-requests/${id(requestID)}`,input),
    privacyExport:(requestID:string,preview=false)=>request<Schemas['PrivacyExport']>('GET',`/${preview?'admin':'me'}/privacy-requests/${id(requestID)}/${preview?'export-preview':'export'}`),
    checkoutDisclosure:(stringerID:string)=>request<Schemas['CheckoutDisclosure']>('GET',`/stringers/${id(stringerID)}/checkout-disclosure`),
    publishLegal:(stringerID:string,document:Schemas['LegalDocument'])=>request<Schemas['CheckoutDisclosure']>('POST',`/admin/stringers/${id(stringerID)}/legal-versions`,document),
    bookingConfirmation:(orderID:string)=>request<Schemas['BookingConfirmation']>('GET',`/orders/${id(orderID)}/confirmation`),
    ownBookingReview: (order: string) => request<Schemas['OwnReview']>('GET', `/orders/${id(order)}/review`),
    saveBookingReview: (order: string, input: Schemas['ReviewInput']) => request<Schemas['OwnReview']>('PUT', `/orders/${id(order)}/review`, input),
    withdrawBookingReview: (order: string) => request<Schemas['ReadResult']>('PUT', `/orders/${id(order)}/review/withdrawal`),
    publicReviews: (business: string) => request<Schemas['PublicReviews']>('GET', `/stringers/${id(business)}/reviews`),
    reportBookingReview: (business: string, review: string, reason: string) => request<Schemas['ReadResult']>('PUT', `/stringers/${id(business)}/reviews/${id(review)}/report`, { reason }),
    reportedBookingReviews: (page: number) => request<Schemas['ReportedReviewPage']>('GET', '/admin/reviews', undefined, { page: String(page) }),
    moderateBookingReview: (review: string, decision: Schemas['ReviewDecision']) => request<Schemas['ReadResult']>('PATCH', `/admin/reviews/${id(review)}`, decision),
    handoverOptions: (businessID: string) => request<Schemas['HandoverOptions']>('GET', `/stringers/${id(businessID)}/handover`),
    manageHandover: (businessID: string) => request<Schemas['HandoverOptions']>('GET', `/stringers/${id(businessID)}/manage/handover`),
    saveHandover: (businessID: string, input: Schemas['HandoverSettings']) => request<Schemas['HandoverSettings']>('PUT', `/stringers/${id(businessID)}/manage/handover`, input),
    addHandoverSlot: (businessID: string, input: Schemas['HandoverSlotInput']) => request<Schemas['HandoverSlot']>('POST', `/stringers/${id(businessID)}/manage/handover/slots`, input),
    withdrawHandoverSlot: (businessID: string, slotID: string) => request<Schemas['HandoverResult']>('DELETE', `/stringers/${id(businessID)}/manage/handover/slots/${id(slotID)}`),
    orderHandovers: (orderID: string) => request<Schemas['OrderHandovers']>('GET', `/orders/${id(orderID)}/handover`),
    selectCollectionSlot: (orderID: string, slotID: string) => request<Schemas['HandoverResult']>('PUT', `/orders/${id(orderID)}/handover/collection`, { slot_id: slotID }),
    createOrder: (quoteID: string, idempotencyKey: string, acceptance?: Schemas['BookingAcceptance'], paymentMethod: 'cash'|'onsite'|'online' = 'cash', dropOffSlotID?: string) => request<Order>('POST', '/orders', { quote_id: quoteID, payment_method: paymentMethod, ...(acceptance?{acceptance}:{}), ...(dropOffSlotID?{drop_off_slot_id:dropOffSlotID}:{}) }, undefined, idempotencyKey),
    savedRackets: () => request<Schemas['SavedRacketList']>('GET', '/orders/saved-rackets'),
    orders: (filters: SearchFilters = {}) => request<Schemas['OrderPage']>('GET', '/orders', undefined, filters),
    order: (orderID: string) => request<Order>('GET', `/orders/${id(orderID)}`),
    tracking: (orderID: string) => request<Schemas['OrderTracking']>('GET', `/orders/${id(orderID)}/tracking`),
    trackingUpdates: (orderID: string, filters: SearchFilters = {}) => request<Schemas['TrackingUpdatePage']>('GET', `/orders/${id(orderID)}/tracking-updates`, undefined, filters),
    requestCollection: (orderID: string, input: Schemas['CollectionRequest'], key: string) => request<Schemas['TrackingUpdate']>('POST', `/orders/${id(orderID)}/collection-request`, input, undefined, key),
    updateTracking: (orderID: string, input: Schemas['TrackingInput'], key: string) => request<Schemas['TrackingUpdate']>('POST', `/orders/${id(orderID)}/tracking-updates`, input, undefined, key),
    messages: (orderID: string, filters: SearchFilters = {}) => request<Schemas['MessagePage']>('GET', `/orders/${id(orderID)}/messages`, undefined, filters),
    sendMessage: (orderID: string, body: string, key: string) => request<Schemas['OrderMessage']>('POST', `/orders/${id(orderID)}/messages`, { body }, undefined, key),
    readMessages: (orderID: string, lastMessageID: string) => request<Schemas['ReadResult']>('POST', `/orders/${id(orderID)}/messages/read`, { last_message_id: lastMessageID }),
    notifications: (filters: SearchFilters = {}) => request<Schemas['NotificationPage']>('GET', '/notifications', undefined, filters),
    readNotification: (notificationID: string) => request<Schemas['ReadResult']>('POST', `/notifications/${id(notificationID)}/read`, {}),
    incomingOrder: (stringerID: string, orderID: string) => request<Schemas['IncomingOrder']>('GET', `/stringers/${id(stringerID)}/orders/${id(orderID)}`),
    incomingOrders: (stringerID: string, filters: SearchFilters = {}) => request<Schemas['OrderPage']>('GET', `/stringers/${id(stringerID)}/orders`, undefined, filters),
    updateOrderStatus: (orderID: string, status: OrderStatus) => request<Order>('PATCH', `/orders/${id(orderID)}/status`, { status }),
    applyStringer: (profile: Schemas['ProfileInput']) => request<Stringer>('POST', '/stringers', profile),
    updateProfile: (stringerID: string, profile: Schemas['ProfileInput']) => request<Stringer>('PUT', `/stringers/${id(stringerID)}`, profile),
    managementProfile: (stringerID: string) => request<ManagementProfile>('GET', `/stringers/${id(stringerID)}/manage/profile`),
    businessUsage: (stringerID: string) => request<BusinessUsage>('GET', `/stringers/${id(stringerID)}/billing`),
    subscriptionCheckout: (stringerID: string) => request<Schemas['RedirectURL']>('POST', `/stringers/${id(stringerID)}/billing/checkout`, {}),
    subscriptionPortal: (stringerID: string) => request<Schemas['RedirectURL']>('POST', `/stringers/${id(stringerID)}/billing/portal`, {}),
    paymentOptions: (business: string) => request<Schemas['PaymentOptions']>('GET', `/stringers/${id(business)}/payment-options`),
    paymentSettings: (business: string) => request<Schemas['PaymentOptions']>('GET', `/stringers/${id(business)}/manage/payment-options`),
    savePaymentSettings: (business: string, settings: Schemas['PaymentSettingsInput']) => request<Schemas['PaymentOptions']>('PUT', `/stringers/${id(business)}/manage/payment-options`, settings),
    paymentOnboarding: (business: string) => request<Schemas['RedirectURL']>('POST', `/stringers/${id(business)}/payments/onboarding`, {}),
    orderPaymentCheckout: (order: string) => request<Schemas['RedirectURL']>('POST', `/orders/${id(order)}/payment-checkout`, {}),
    confirmOnsiteReceipt: (order: string, method: 'cash'|'card') => request<Order>('POST', `/orders/${id(order)}/onsite-receipt`, {method}),
    confirmCashReceipt: (orderID: string) => request<Order>('POST', `/orders/${id(orderID)}/cash-receipt`, {}),
    businessActivity: (business: string) => request<Schemas['ActivityReport']>('GET', `/stringers/${id(business)}/manage/activity`),
    orderSummary: (stringerID: string) => request<Schemas['OrderSummary']>('GET', `/stringers/${id(stringerID)}/manage/summary`),
    manageServices: (stringerID: string) => request<Schemas['ServiceList']>('GET', `/stringers/${id(stringerID)}/manage/services`),
    saveService: (stringerID: string, policy: Schemas['ServiceInput']) => request<Service>('PUT', `/stringers/${id(stringerID)}/services/${policy.sport}`, policy),
    manageInventory: (stringerID: string, filters: SearchFilters & { unlisted?: boolean } = {}) => request<Schemas['VariantPage']>('GET', `/stringers/${id(stringerID)}/manage/inventory`, undefined, filters),
    saveInventory: (stringerID: string, variantID: string, offering: Schemas['InventoryInput']) => request<Schemas['IDResponse']>('PUT', `/stringers/${id(stringerID)}/inventory/${id(variantID)}`, offering),
    removeInventory: (stringerID: string, variantID: string) => request<Schemas['ReadResult']>('DELETE', `/stringers/${id(stringerID)}/inventory/${id(variantID)}`),
    lots: (stringerID: string, filters: SearchFilters = {}) => request<Schemas['LotPage']>('GET', `/stringers/${id(stringerID)}/inventory/lots`, undefined, filters),
    receiveStock: (stringerID: string, variantID: string, lot: Schemas['LotInput']) => request<Schemas['Lot']>('POST', `/stringers/${id(stringerID)}/inventory/${id(variantID)}/lots`, lot),
    adjustStock: (stringerID: string, lotID: string, adjustment: Schemas['AdjustmentInput']) => request<Schemas['Lot']>('POST', `/stringers/${id(stringerID)}/inventory/lots/${id(lotID)}/adjustments`, adjustment),
    admin: {
      grips: (filters: GripFilters = {}) => request<Schemas['GripProductPage']>('GET', '/admin/grips', undefined, filters),
      createGrip: (input: Schemas['GripInput'], key: string) => request<GripProduct>('POST', '/admin/grips', input, undefined, key),
      updateGrip: (productID: string, input: Schemas['GripInput']) => request<GripProduct>('PUT', `/admin/grips/${id(productID)}`, input),
      products: (filters: CatalogueFilters = {}) => request<Schemas['ProductPage']>('GET', '/admin/string-products', undefined, filters),
      product: (productID: string) => request<Product>('GET', `/admin/string-products/${id(productID)}`),
      variants: (filters: CatalogueFilters = {}) => request<Schemas['CatalogueVariantPage']>('GET', '/admin/string-variants', undefined, filters),
      variantPhotoURL: (variant: string) => `${base}/admin/string-variants/${id(variant)}/photo`,
      saveVariantPhoto: (variant: string, colour: string, data: string) => request<Schemas['ReadResult']>('PUT', `/admin/string-variants/${id(variant)}/photo`, { colour, data }),
      deleteVariantPhoto: (variant: string) => request<Schemas['ReadResult']>('DELETE', `/admin/string-variants/${id(variant)}/photo`),
      variant: (variantID: string) => request<CatalogueVariant>('GET', `/admin/string-variants/${id(variantID)}`),
      rackets: (filters: CatalogueFilters = {}) => request<Schemas['RacketPage']>('GET', '/admin/rackets', undefined, filters),
      racket: (racketID: string) => request<Racket>('GET', `/admin/rackets/${id(racketID)}`),
      activity: () => request<Schemas['ActivityReport']>('GET', '/admin/activity'),
      applications: (filters: SearchFilters = {}) => request<Schemas['StringerPage']>('GET', '/admin/stringer-applications', undefined, filters),
      reviewStringer: (stringerID: string, status: 'approved' | 'rejected' | 'suspended', reason: string) => request<Stringer>('PATCH', `/admin/stringers/${id(stringerID)}/approval`, { status, reason }),
      createProduct: (product: Schemas['ProductInput']) => request<Schemas['Product']>('POST', '/admin/string-products', product),
      updateProduct: (productID: string, product: Schemas['ProductInput']) => request<Schemas['Product']>('PUT', `/admin/string-products/${id(productID)}`, product),
      createVariant: (variant: Schemas['VariantInput']) => request<Schemas['IDResponse']>('POST', '/admin/string-variants', variant),
      updateVariant: (variantID: string, variant: Schemas['VariantInput']) => request<Schemas['IDResponse']>('PUT', `/admin/string-variants/${id(variantID)}`, variant),
      createRacket: (racket: Schemas['RacketInput']) => request<Schemas['Racket']>('POST', '/admin/rackets', racket),
      updateRacket: (racketID: string, racket: Schemas['RacketInput']) => request<Schemas['Racket']>('PUT', `/admin/rackets/${id(racketID)}`, racket),
    },
  }
}

export const marketplaceAPI = createMarketplaceClient()
