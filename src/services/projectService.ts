import { supabase } from '@/lib/supabaseClient';
import type { 
  Project, 
  ProjectDocumentSelection, 
  CreateProjectInput, 
  UpdateProjectInput, 
  DocumentSelectionInput, 
  ReorderDocumentsInput,
  ProjectWithSelections
} from '@/types/project';

export class ProjectService {
  /**
   * Create a new project
   */
  async createProject(input: CreateProjectInput): Promise<Project> {
    const { data, error } = await supabase
      .from('projects')
      .insert([input])
      .select()
      .single();

    if (error) {
      console.error('Error creating project:', error);
      throw new Error(error.message || 'Failed to create project');
    }

    return data as Project;
  }

  /**
   * Update an existing project
   */
  async updateProject(
    id: string, 
    updates: UpdateProjectInput
  ): Promise<Project> {
    const { data, error } = await supabase
      .from('projects')
      .update({
        ...updates,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('Error updating project:', error);
      throw new Error(error.message || 'Failed to update project');
    }

    return data as Project;
  }

  /**
   * Get a project by ID with its document selections
   */
  async getProjectWithSelections(id: string): Promise<ProjectWithSelections> {
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select(`
        *,
        document_selections (
          id,
          document_id,
          sort_order,
          document:documents (
            id,
            name,
            file_path,
            type
          )
        )
      `)
      .eq('id', id)
      .single();

    if (projectError) {
      console.error('Error fetching project:', projectError);
      throw new Error(projectError.message || 'Failed to fetch project');
    }

    return project as unknown as ProjectWithSelections;
  }

  /**
   * Get all projects for the current user
   */
  async getUserProjects(): Promise<Project[]> {
    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .order('updated_at', { ascending: false });

    if (error) {
      console.error('Error fetching projects:', error);
      throw new Error(error.message || 'Failed to fetch projects');
    }

    return data as Project[];
  }

  /**
   * Save document selections for a project
   */
  async saveDocumentSelections({
    project_id,
    document_ids
  }: DocumentSelectionInput): Promise<ProjectDocumentSelection[]> {
    // First, delete existing selections
    const { error: deleteError } = await supabase
      .from('project_document_selections')
      .delete()
      .eq('project_id', project_id);

    if (deleteError) {
      console.error('Error clearing existing selections:', deleteError);
      throw new Error(deleteError.message || 'Failed to update document selections');
    }

    if (document_ids.length === 0) {
      // If no documents selected, update project status and return empty array
      await this.updateProject(project_id, { documents_selected: false });
      return [];
    }

    // Insert new selections
    const selections = document_ids.map((doc_id, index) => ({
      project_id,
      document_id: doc_id,
      sort_order: index
    }));

    const { data, error } = await supabase
      .from('project_document_selections')
      .insert(selections)
      .select();

    if (error) {
      console.error('Error saving document selections:', error);
      throw new Error(error.message || 'Failed to save document selections');
    }

    // Update project status
    await this.updateProject(project_id, { documents_selected: true });

    return data as ProjectDocumentSelection[];
  }

  /**
   * Reorder documents for a project
   */
  async reorderDocuments({
    project_id,
    document_ids
  }: ReorderDocumentsInput): Promise<void> {
    const updates = document_ids.map((doc_id, index) => ({
      document_id: doc_id,
      sort_order: index
    }));

    // Use a transaction to update all sort orders
    const { error } = await supabase.rpc('update_document_sort_orders', {
      project_id,
      updates: updates.map(update => ({
        document_id: update.document_id,
        sort_order: update.sort_order
      }))
    });

    if (error) {
      console.error('Error reordering documents:', error);
      throw new Error(error.message || 'Failed to reorder documents');
    }
  }

  /**
   * Get document selections for a project
   */
  async getDocumentSelections(
    project_id: string
  ): Promise<ProjectDocumentSelection[]> {
    const { data, error } = await supabase
      .from('project_document_selections')
      .select('*, document:documents(*)')
      .eq('project_id', project_id)
      .order('sort_order');

    if (error) {
      console.error('Error fetching document selections:', error);
      throw new Error(error.message || 'Failed to fetch document selections');
    }

    return data as unknown as ProjectDocumentSelection[];
  }

  /**
   * Generate a packet for a project
   */
  async generatePacket(project_id: string): Promise<{
    url: string;
    documents: Array<{
      id: string;
      name: string;
      url: string;
    }>;
  }> {
    // First, get all selected documents with their signed URLs
    const { data, error } = await supabase
      .rpc('copy_selections_to_packet', { project_id })
      .select('*');

    if (error) {
      console.error('Error generating packet:', error);
      throw new Error(error.message || 'Failed to generate packet');
    }

    if (!data || data.length === 0) {
      throw new Error('No documents selected for this project');
    }

    // Generate signed URLs for each document
    const documents = await Promise.all(
      data.map(async (doc: any) => {
        const { data: urlData } = await supabase.storage
          .from('documents')
          .createSignedUrl(doc.file_path, 3600);

        return {
          id: doc.document_id,
          name: doc.document_name,
          url: urlData?.signedUrl || ''
        };
      })
    );

    // In a real implementation, you would merge the PDFs here
    // For now, we'll return the list of documents with their URLs
    // and the frontend can handle the merging

    return {
      url: '', // This would be the URL to the merged PDF
      documents
    };
  }
}

export const projectService = new ProjectService();
