import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { projectService } from '@/services/projectService';
import type { Project, ProjectWithSelections } from '@/types/project';

interface ProjectContextType {
  projects: Project[];
  currentProject: ProjectWithSelections | null;
  isLoading: boolean;
  error: string | null;
  createProject: (input: any) => Promise<Project>;
  updateProject: (id: string, updates: any) => Promise<Project>;
  getProject: (id: string) => Promise<ProjectWithSelections>;
  refreshProjects: () => Promise<void>;
  clearError: () => void;
}

const ProjectContext = createContext<ProjectContextType | undefined>(undefined);

export const ProjectProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [currentProject, setCurrentProject] = useState<ProjectWithSelections | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchProjects = async () => {
    setIsLoading(true);
    try {
      const data = await projectService.getUserProjects();
      setProjects(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load projects');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  const createProject = async (input: any) => {
    setIsLoading(true);
    try {
      const newProject = await projectService.createProject(input);
      await fetchProjects();
      return newProject;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to create project';
      setError(message);
      throw new Error(message);
    } finally {
      setIsLoading(false);
    }
  };

  const updateProject = async (id: string, updates: any) => {
    setIsLoading(true);
    try {
      const updatedProject = await projectService.updateProject(id, updates);
      await fetchProjects();
      
      // Update current project if it's the one being updated
      if (currentProject?.id === id) {
        setCurrentProject({
          ...currentProject,
          ...updatedProject
        });
      }
      
      return updatedProject;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to update project';
      setError(message);
      throw new Error(message);
    } finally {
      setIsLoading(false);
    }
  };

  const getProject = async (id: string) => {
    setIsLoading(true);
    try {
      const project = await projectService.getProjectWithSelections(id);
      setCurrentProject(project);
      return project;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch project';
      setError(message);
      throw new Error(message);
    } finally {
      setIsLoading(false);
    }
  };

  const refreshProjects = async () => {
    await fetchProjects();
  };

  const clearError = () => {
    setError(null);
  };

  return (
    <ProjectContext.Provider
      value={{
        projects,
        currentProject,
        isLoading,
        error,
        createProject,
        updateProject,
        getProject,
        refreshProjects,
        clearError,
      }}
    >
      {children}
    </ProjectContext.Provider>
  );
};

export const useProjects = (): ProjectContextType => {
  const context = useContext(ProjectContext);
  if (context === undefined) {
    throw new Error('useProjects must be used within a ProjectProvider');
  }
  return context;
};
