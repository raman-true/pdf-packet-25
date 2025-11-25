import { supabase } from '@/lib/supabaseClient';
import { storageService } from './storageService';
import type { Document, DocumentType, ProductType } from '@/types';

// Initialize storage bucket when the service is imported
const initializeStorage = async () => {
  try {
    await storageService.ensureBucketExists('documents', true);
    console.log('Storage bucket initialized successfully');
  } catch (error) {
    console.error('Failed to initialize storage:', error);
  }
};

// Initialize storage bucket
initializeStorage();

class DocumentService {
  /**
   * Get all documents
   */
  async getAllDocuments(): Promise<Document[]> {
    try {
      const { data, error } = await supabase
        .from('documents')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        throw new Error(error.message);
      }

      return data || [];
    } catch (error) {
      console.error('Failed to load documents:', error);
      throw error;
    }
  }

  /**
   * Get documents by product type
   */
  async getDocumentsByProductType(productType: ProductType): Promise<Document[]> {
    try {
      console.log(`Fetching documents for product type: ${productType}`);
      const { data, error } = await supabase
        .from('documents')
        .select('*')
        .eq('product_type', productType)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Supabase error:', {
          message: error.message,
          details: error.details,
          hint: error.hint,
          code: error.code
        });
        throw new Error(`Failed to load documents: ${error.message}`);
      }

      console.log(`Found ${data?.length || 0} documents for product type ${productType}`);
      return data || [];
    } catch (error) {
      console.error('Error in getDocumentsByProductType:', {
        error,
        productType,
        timestamp: new Date().toISOString()
      });
      throw new Error(`Failed to load documents for ${productType}. Please try again later.`);
    }
  }

  /**
   * Get a single document by ID
   */
  async getDocument(id: string): Promise<Document | null> {
    try {
      const { data, error } = await supabase
        .from('documents')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error) {
        throw new Error(error.message);
      }

      return data;
    } catch (error) {
      console.error('Failed to get document:', error);
      throw error;
    }
  }

  /**
   * Upload a new document
   */
  async uploadDocument(
    file: File, 
    type: DocumentType, 
    productType: ProductType,
    onProgress?: (progress: number) => void
  ): Promise<Document> {
    try {
      // Validate file
      const validation = await this.validatePDF(file);
      if (!validation.valid) {
        throw new Error(validation.error || 'Invalid PDF file');
      }

      // Generate unique file path
      const fileExt = file.name.split('.').pop();
      const fileName = `${Date.now()}-${Math.random().toString(36).substring(2, 10)}-${file.name}`;
      const filePath = fileName;

      // Upload to Supabase Storage using storage service
      await storageService.ensureBucketExists('documents', true);
      const { path } = await storageService.uploadFile('documents', filePath, file, {
        cacheControl: '3600',
        upsert: false,
      });

      // Get public URL
      const publicUrl = storageService.getPublicUrl('documents', path);

      if (onProgress) onProgress(50);

      // Save document metadata to database
      const { data: document, error: dbError } = await supabase
        .from('documents')
        .insert({
          name: file.name,
          type,
          product_type: productType,
          file_path: path,
          url: publicUrl,
          size: file.size,
          mime_type: file.type,
        })
        .select()
        .single();

      if (dbError) {
        throw new Error(`Failed to save document metadata: ${dbError.message}`);
      }

      if (onProgress) onProgress(100);

      return document as Document;
    } catch (error) {
      console.error('Failed to upload document:', error);
      throw error;
    }
  }

  /**
   * Delete a document
   */
  async deleteDocument(id: string): Promise<void> {
    try {
      // First, get the document to get the file path
      const { data: document, error: getError } = await supabase
        .from('documents')
        .select('file_path')
        .eq('id', id)
        .single();

      if (getError) {
        throw new Error(`Failed to find document: ${getError.message}`);
      }

      if (!document) {
        throw new Error('Document not found');
      }

      // Delete the file from storage
      const { error: deleteError } = await supabase.storage
        .from('documents')
        .remove([document.file_path]);

      if (deleteError) {
        throw new Error(`Failed to delete file from storage: ${deleteError.message}`);
      }

      // Delete the document record from the database
      const { error: dbError } = await supabase
        .from('documents')
        .delete()
        .eq('id', id);

      if (dbError) {
        throw new Error(`Failed to delete document record: ${dbError.message}`);
      }
    } catch (error) {
      console.error('Failed to delete document:', error);
      throw error;
    }
  }

  /**
   * Validate PDF file
   */
  private async validatePDF(file: File): Promise<{ valid: boolean; error?: string }> {
    if (file.type !== 'application/pdf') {
      return { valid: false, error: 'File must be a PDF document' };
    }

    const MAX_SIZE = 50 * 1024 * 1024; // 50MB
    if (file.size > MAX_SIZE) {
      return { valid: false, error: 'File size exceeds 50MB limit' };
    }

    if (file.size < 1024) {
      return { valid: false, error: 'File is too small to be a valid PDF' };
    }

    try {
      const arrayBuffer = await file.slice(0, 5).arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      const signature = String.fromCharCode(...bytes);

      if (!signature.startsWith('%PDF')) {
        return { valid: false, error: 'File does not appear to be a valid PDF' };
      }

      return { valid: true };
    } catch (error) {
      return { valid: false, error: 'Failed to read file' };
    }
  }
}

export const documentService = new DocumentService();
