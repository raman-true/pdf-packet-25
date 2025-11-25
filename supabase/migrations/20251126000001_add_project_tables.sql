-- Create projects table
CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_name TEXT NOT NULL,
  project_number TEXT,
  project_location TEXT,
  client_name TEXT,
  client_email TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  status TEXT DEFAULT 'draft' CHECK (status IN ('draft', 'in_progress', 'completed', 'archived')),
  documents_selected BOOLEAN DEFAULT FALSE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

-- Create project_document_selections table
CREATE TABLE IF NOT EXISTS project_document_selections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(project_id, document_id)
);

-- Create index for faster lookups
CREATE INDEX idx_project_docs_project_id ON project_document_selections(project_id);
CREATE INDEX idx_project_docs_document_id ON project_document_selections(document_id);
CREATE INDEX idx_project_docs_sort_order ON project_document_selections(sort_order);

-- Enable RLS on new tables
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_document_selections ENABLE ROW LEVEL SECURITY;

-- RLS Policies for projects
CREATE POLICY "Users can view their own projects" 
  ON projects FOR SELECT 
  USING (auth.uid() = created_by);

CREATE POLICY "Users can insert their own projects"
  ON projects FOR INSERT
  WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Users can update their own projects"
  ON projects FOR UPDATE
  USING (auth.uid() = created_by);

CREATE POLICY "Users can delete their own projects"
  ON projects FOR DELETE
  USING (auth.uid() = created_by);

-- RLS Policies for project_document_selections
CREATE POLICY "Users can view their project document selections"
  ON project_document_selections FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM projects 
    WHERE projects.id = project_document_selections.project_id 
    AND projects.created_by = auth.uid()
  ));

CREATE POLICY "Users can manage their project document selections"
  ON project_document_selections FOR ALL
  USING (EXISTS (
    SELECT 1 FROM projects 
    WHERE projects.id = project_document_selections.project_id 
    AND projects.created_by = auth.uid()
  ));

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create triggers for updated_at
CREATE TRIGGER update_projects_updated_at
BEFORE UPDATE ON projects
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- Function to update documents_selected flag
CREATE OR REPLACE FUNCTION update_documents_selected_flag()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE projects 
    SET documents_selected = EXISTS (
      SELECT 1 FROM project_document_selections 
      WHERE project_id = OLD.project_id
    )
    WHERE id = OLD.project_id;
  ELSE
    UPDATE projects 
    SET documents_selected = TRUE
    WHERE id = NEW.project_id;
  END IF;
  
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Create triggers for documents_selected flag
CREATE TRIGGER update_documents_selected_after_insert
AFTER INSERT ON project_document_selections
FOR EACH ROW
EXECUTE FUNCTION update_documents_selected_flag();

CREATE TRIGGER update_documents_selected_after_delete
AFTER DELETE ON project_document_selections
FOR EACH ROW
EXECUTE FUNCTION update_documents_selected_flag();

-- Function to copy document selections to a new packet
CREATE OR REPLACE FUNCTION copy_selections_to_packet(project_id UUID)
RETURNS TABLE(
  document_id UUID,
  document_name TEXT,
  file_path TEXT,
  sort_order INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    d.id as document_id,
    d.name as document_name,
    d.file_path,
    pds.sort_order
  FROM project_document_selections pds
  JOIN documents d ON pds.document_id = d.id
  WHERE pds.project_id = $1
  ORDER BY pds.sort_order;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
