export type CustomerStatus = "pending" | "verified" | "rejected" | "on_hold";

export interface CustomerFile {
  _id?: string;
  filePath?: string;
  fileOriginalName?: string;
  uploadedAt?: string;
}

/** Customer as returned by `/api/customers` (see backend/models/Customer.js). */
export interface Customer {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  type?: string;
  serviceType?: string;
  address?: string;
  description?: string;
  status: CustomerStatus;
  remarks?: string;
  submittedAt?: string;
  createdAt: string;
  updatedAt?: string;
  files: CustomerFile[];
  /** Legacy single-file fields kept by older records. */
  filePath?: string;
  fileOriginalName?: string;
}
