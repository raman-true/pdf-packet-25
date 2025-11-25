{{ ... }}
import type { Document, ProductType } from '@/types';

// Constants
const BUCKET_NAME = 'documents';

interface ValidationResult {
  valid: boolean;
  error?: string;
}

interface DocumentWithUrl extends Document {
  url: string;
}

interface DocumentWithData extends DocumentWithUrl {
  fileData: string;
}

// Ensure the bucket is accessible
const ensureBucketAccess = async (): Promise<boolean> => {
  try {
    const { data, error } = await supabase.storage.getBucket(BUCKET_NAME);
    if (error) throw error;
    return !!data;
  } catch (error) {
    console.error('Error accessing documents bucket:', error);
    throw new Error('Failed to access documents storage. Please try again later.');
  }
};

class DocumentService {
  private readonly BUCKET_NAME = 'documents';
  private readonly PUBLIC_URL: string;

  constructor() {
    this.PUBLIC_URL = `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/${this.BUCKET_NAME}/`;
    // Initialize bucket access on service creation
    ensureBucketAccess().catch(console.error);
  }

  /**
   * Enrich document with signed URL
   */
  private async enrichDocumentWithUrl(doc: Document): Promise<DocumentWithUrl> {
    if (!doc.file_path) {
      return { ...doc, url: '' };
    }

    try {
      const { data, error } = await supabase.storage
        .from(this.BUCKET_NAME)
        .createSignedUrl(doc.file_path, 3600);
      
      if (error || !data) {
        console.error('Error generating signed URL:', error);
        return { ...doc, url: '' };
      }

      return {
        ...doc,
        url: data.signedUrl || `${this.PUBLIC_URL}${encodeURIComponent(doc.file_path)}`
      };
    } catch (error) {
      console.error('Error generating signed URL:', error);
      return { ...doc, url: '' };
    }
  }

  /**
   * Get all documents with signed URLs
   */
  async getAllDocuments(): Promise<DocumentWithUrl[]> {
    try {
      await ensureBucketAccess();
      
      const { data: documents, error } = await supabase
        .from('documents')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Database error:', error);
        throw new Error('Failed to fetch documents. Please try again.');
      }

      if (!documents || documents.length === 0) return [];

      const documentsWithUrls = await Promise.all(
        documents.map(async (doc) => this.enrichDocumentWithUrl(doc))
      );

      return documentsWithUrls;
    } catch (error) {
      console.error('Failed to load documents:', error);
      throw new Error('Failed to load documents. Please try again later.');
    }
  }

  /**
   * Get all documents for a specific product type with signed URLs
   */
  async getDocumentsByProductType(productType: ProductType): Promise<DocumentWithUrl[]> {
    try {
      await ensureBucketAccess();
      
      const { data: documents, error } = await supabase
        .from('documents')
        .select('*')
        .eq('product_type', productType)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Database error:', error);
        throw new Error('Failed to fetch documents. Please try again.');
      }

      if (!documents || documents.length === 0) return [];

      const documentsWithUrls = await Promise.all(
        documents.map(async (doc) => this.enrichDocumentWithUrl(doc))
      );

      return documentsWithUrls;
    } catch (error) {
      console.error('Failed to load documents:', error);
      throw new Error('Failed to load documents. Please try again later.');
    }
  }

  /**
   * Get a single document by ID with a signed URL
   */
  async getDocument(id: string): Promise<DocumentWithUrl | null> {
    try {
      await ensureBucketAccess();
      
      const { data, error } = await supabase
        .from('documents')
        .select('*')
        .eq('id', id)
        .single();

      if (error || !data) {
        console.error('Document fetch error:', error);
        return null;
      }

      return this.enrichDocumentWithUrl(data);
    } catch (error) {
      console.error('Failed to get document:', error);
      throw new Error('Failed to load document. Please try again later.');
    }
  }

  /**
   * Enrich document with signed URL
   */
  private async enrichDocumentWithUrl(doc: Document): Promise<Document> {
    if (!doc.file_path) {
      return { ...doc, url: '' };
    }

    try {
      const { data, error } = await supabase.storage
        .from(this.BUCKET_NAME)
        .createSignedUrl(doc.file_path, 3600);
      
      if (error || !data) {
        console.error('Error generating signed URL:', error);
        return { ...doc, url: '' };
      }

      return {
        ...doc,
        url: data.signedUrl || `${this.PUBLIC_URL}${encodeURIComponent(doc.file_path)}`
      };
    } catch (error) {
      console.error('Error generating signed URL:', error);
      return { ...doc, url: '' };
    }
  }

  /**
   * Validate PDF file
   */
  async validatePDF(file: File): Promise<ValidationResult> {
    // Check file type
    if (file.type !== 'application/pdf') {
      return { valid: false, error: 'File must be a PDF document' };
    }

    // Check file size (50MB limit)
    const maxSize = 50 * 1024 * 1024; // 50MB
    if (file.size > maxSize) {
      return { valid: false, error: 'File size exceeds 50MB limit' };
    }

    // Check if file is too small to be a valid PDF
    if (file.size < 1024) {
      return { valid: false, error: 'File is too small to be a valid PDF' };
    }

    // Check file signature (first 4 bytes should be '%PDF')
    try {
      const arrayBuffer = await file.slice(0, 4).arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      const signature = String.fromCharCode(...bytes);

      if (signature !== '%PDF') {
        return { valid: false, error: 'File does not appear to be a valid PDF' };
      }
      
      return { valid: true };
    } catch (error) {
      console.error('Error validating PDF:', error);
      return { valid: false, error: 'Error validating PDF file' };
    }
  }

  /**
   * Extract a clean document name from filename
   */
  private extractDocumentName(filename: string, type: string): string {
    const name = filename.replace(/\.pdf$/i, '');
    const typeMap: Record<string, string> = {
      TDS: 'Technical Data Sheet',
      ESR: 'Evaluation Report',
      MSDS: 'Material Safety Data Sheet',
      LEED: 'LEED Credit Guide',
      installation: 'Installation Guide',
      warranty: 'Limited Warranty',
      acoustic: 'Acoustical Performance',
      PartSpec: '3-Part Specifications'
    };

    return typeMap[type] || name;
  }

  /**
   * Generate a document URL
   */
  getDocumentUrl(filePath: string): string {
    return `${this.PUBLIC_URL}${encodeURIComponent(filePath)}`;
  }

  /**
   * Read file as base64 string
   */
  private readFileAsBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        resolve(base64.split(',')[1]);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  /**
   * Get all documents with file data for worker
   */
  async getAllDocumentsWithData(): Promise<DocumentWithData[]> {
    const results: Array<Document & { fileData: string }> = [];
    
    try {
      const documents = await this.getAllDocuments();

      for (const doc of documents) {
        try {
          if (doc.url) {
            const response = await fetch(doc.url);
            if (response.ok) {
              const blob = await response.blob();
              const fileData = await this.readFileAsBase64(blob);
              results.push({ ...doc, fileData });
            }
          }
        } catch (error) {
          console.error(`Failed to get file data for document ${doc.id}:`, error);
        }
      }

      return results;
    } catch (error) {
      console.error('Failed to get documents with data:', error);
      throw error;
    }
  }

  /**
   * Read file as base64 string
   */
  private readFileAsBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        resolve(base64.split(',')[1]);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }
}

export const documentService = new DocumentService();
