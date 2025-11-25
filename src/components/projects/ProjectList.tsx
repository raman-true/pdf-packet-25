import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useProjects } from '@/contexts/ProjectContext';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Loader2, Plus } from 'lucide-react';

const statusVariant = {
  draft: 'bg-gray-100 text-gray-800',
  in_progress: 'bg-blue-100 text-blue-800',
  completed: 'bg-green-100 text-green-800',
  archived: 'bg-yellow-100 text-yellow-800',
};

export const ProjectList: React.FC = () => {
  const { projects, isLoading, error, createProject } = useProjects();
  const navigate = useNavigate();

  const handleCreateNewProject = async () => {
    try {
      const newProject = await createProject({
        project_name: 'New Project',
        status: 'draft',
      });
      navigate(`/projects/${newProject.id}`);
    } catch (error) {
      console.error('Failed to create project:', error);
    }
  };

  if (isLoading && projects.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-gray-500" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 text-red-600 bg-red-50 rounded-md">
        <p>Error loading projects: {error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">My Projects</h2>
        <Button onClick={handleCreateNewProject}>
          <Plus className="w-4 h-4 mr-2" />
          New Project
        </Button>
      </div>

      {projects.length === 0 ? (
        <div className="text-center py-12 bg-gray-50 rounded-lg">
          <h3 className="text-lg font-medium text-gray-900">No projects yet</h3>
          <p className="mt-2 text-gray-500">
            Get started by creating a new project.
          </p>
          <Button className="mt-4" onClick={handleCreateNewProject}>
            <Plus className="w-4 h-4 mr-2" />
            Create Project
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <Card 
              key={project.id} 
              className="cursor-pointer hover:shadow-md transition-shadow"
              onClick={() => navigate(`/projects/${project.id}`)}
            >
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg font-semibold truncate">
                    {project.project_name}
                  </CardTitle>
                  <Badge 
                    className={`text-xs ${
                      statusVariant[project.status as keyof typeof statusVariant]
                    }`}
                  >
                    {project.status.replace('_', ' ')}
                  </Badge>
                </div>
                {project.project_number && (
                  <p className="text-sm text-gray-500">
                    #{project.project_number}
                  </p>
                )}
              </CardHeader>
              <CardContent>
                <div className="text-sm text-gray-600 space-y-1">
                  <p className="truncate">
                    <span className="font-medium">Client:</span>{' '}
                    {project.client_name || 'Not specified'}
                  </p>
                  <p className="truncate">
                    <span className="font-medium">Location:</span>{' '}
                    {project.project_location || 'Not specified'}
                  </p>
                  <p className="text-xs text-gray-500">
                    Last updated: {format(new Date(project.updated_at), 'MMM d, yyyy')}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
