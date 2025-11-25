import { supabase } from '@/lib/supabaseClient';

export class StorageService {
  /**
   * Ensures a bucket exists in Supabase Storage
   * @param bucketName Name of the bucket to check/create
   * @param isPublic Whether the bucket should be publicly accessible
   */
  async ensureBucketExists(bucketName: string, isPublic: boolean = true): Promise<void> {
    try {
      // Check if bucket exists
      const { data: bucket, error: getBucketError } = await supabase.storage.getBucket(bucketName);
      
      if (getBucketError) {
        if (getBucketError.message.includes('not found')) {
          // Bucket doesn't exist, create it
          console.log(`Creating bucket: ${bucketName}`);
          const { error: createError } = await supabase.storage.createBucket(bucketName, {
            public: isPublic,
            allowedMimeTypes: ['application/pdf'],
            fileSizeLimit: 50 * 1024 * 1024, // 50MB
          });
          
          if (createError) {
            throw new Error(`Failed to create bucket: ${createError.message}`);
          }
          
          console.log(`Bucket created: ${bucketName}`);
        } else {
          throw getBucketError;
        }
      } else {
        console.log(`Bucket already exists: ${bucketName}`);
      }
      
      // Ensure bucket has correct permissions
      if (isPublic) {
        const { error: updateError } = await supabase.storage
          .updateBucket(bucketName, {
            public: true,
            allowedMimeTypes: ['application/pdf'],
            fileSizeLimit: 50 * 1024 * 1024,
          });
          
        if (updateError) {
          console.warn(`Warning: Could not update bucket permissions: ${updateError.message}`);
        }
      }
    } catch (error) {
      console.error('Error in ensureBucketExists:', error);
      throw new Error(`Storage service error: ${error.message}`);
    }
  }
  
  /**
   * Uploads a file to Supabase Storage
   */
  async uploadFile(
    bucketName: string,
    filePath: string,
    file: File,
    options: {
      cacheControl?: string;
      upsert?: boolean;
    } = {}
  ): Promise<{ path: string }> {
    try {
      await this.ensureBucketExists(bucketName);
      
      const { data, error } = await supabase.storage
        .from(bucketName)
        .upload(filePath, file, {
          cacheControl: options.cacheControl || '3600',
          upsert: options.upsert || false,
          contentType: file.type,
        });
        
      if (error) {
        throw new Error(`Failed to upload file: ${error.message}`);
      }
      
      return { path: data.path };
    } catch (error) {
      console.error('Error uploading file:', error);
      throw new Error(`File upload failed: ${error.message}`);
    }
  }
  
  /**
   * Gets a public URL for a file in storage
   */
  getPublicUrl(bucketName: string, filePath: string): string {
    const { data } = supabase.storage
      .from(bucketName)
      .getPublicUrl(filePath);
      
    return data.publicUrl;
  }
}

export const storageService = new StorageService();
