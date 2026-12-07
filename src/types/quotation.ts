export type DocumentSections = "membersDetails" | "societyDetails" | "witnessDetails";

export type DocumentsType = string[] | Record<DocumentSections, string[]>;

/** Static service template from `src/data/servicesData.js`. */
export interface ServiceDefinition {
  title: string;
  documents: DocumentsType;
  steps: string[];
  time: string;
}

/** Payload the quotation form submits to the API. */
export interface QuotationInput {
  serviceKey: string;
  title: string;
  documents: DocumentsType;
  steps: string[];
  time: string;
  baseAmount: number;
  gstPercent: number;
  notes: string;
  clientName: string;
  societyName: string;
  executiveName: string;
  website: string;
  youtube: string;
  contactPhone: string;
  contactEmail: string;
  address: string;
  ownerName: string;
  paymentTerms: string;
  memberLimit: number;
}

/** Quotation as returned by `/api/quotations`. */
export interface Quotation extends Partial<Omit<QuotationInput, "documents">> {
  _id: string;
  quotationNumber: string;
  title: string;
  serviceKey: string;
  createdAt: string;
  documents?: string[] | Partial<Record<DocumentSections, string[]>>;
  totalAmount?: number;
  lastEditedBy?: string;
  history?: Array<{ editedAt: string }>;
}
