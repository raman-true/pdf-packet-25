export type ProjectStatus = 'draft' | 'in_progress' | 'completed' | 'archived';

export interface Project {
  id: string;
  project_name: string;
  project_number?: string;
  project_location?: string;
  client_name?: string;
  client_email?: string;
  created_at: string;
  updated_at: string;
  status: ProjectStatus;
  documents_selected: boolean;
  created_by?: string;
}

export interface ProjectDocumentSelection {
  id: string;
  project_id: string;
  document_id: string;
  sort_order: number;
  created_at: string;
  document?: {
    id: string;
    name: string;
    description?: string;
    file_path: string;
    size: number;
    type: string;
    required: boolean;
    product_type: string;
  };
}

export interface CreateProjectInput {
  project_name: string;
  project_number?: string;
  project_location?: string;
  client_name?: string;
  client_email?: string;
}

export interface UpdateProjectInput extends Partial<CreateProjectInput> {
  status?: ProjectStatus;
  documents_selected?: boolean;
}

export interface DocumentSelectionInput {
  project_id: string;
  document_ids: string[];
}

export interface ReorderDocumentsInput {
  project_id: string;
  document_ids: string[];
}

export interface ProjectWithSelections extends Project {
  document_selections: Array<{
    id: string;
    document_id: string;
    sort_order: number;
    document: {
      id: string;
      name: string;
      file_path: string;
      type: string;
    };
  }>;
}
