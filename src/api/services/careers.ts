import client from '../client';

/** Open roles at Edudeen (public /careers) and the admin tools that manage them. */

export type JobType = 'full_time' | 'part_time' | 'contract' | 'internship';
export const JOB_TYPE_LABEL: Record<JobType, string> = { full_time: 'Full time', part_time: 'Part time', contract: 'Contract', internship: 'Internship' };

export interface PublicJob {
  slug: string; title: string; department: string; location: string; type: JobType; remote: boolean;
  description: string; requirements: string; applyEmail: string; publishedAt: string | null; updatedAt: string | null;
}
export interface AdminJob {
  _id: string; slug: string; title: string; department?: string; location?: string; type: JobType; remote?: boolean;
  description?: string; requirements?: string; applyEmail?: string; status: 'open' | 'closed'; publishedAt?: string | null;
}
export type JobEdit = Partial<Pick<AdminJob, 'slug' | 'title' | 'department' | 'location' | 'type' | 'remote' | 'description' | 'requirements' | 'applyEmail'>>;

export const apiCareers = () => client.get<never, { success: boolean; data: { jobs: PublicJob[]; applyEmail: string } }>('/api/careers');
export const apiCareer = (slug: string) => client.get<never, { success: boolean; data: PublicJob }>(`/api/careers/${encodeURIComponent(slug)}`);

const A = '/api/admin/careers';
export const apiAdminCareers = () => client.get<never, { success: boolean; data: { jobs: AdminJob[]; fallbackEmail: string } }>(A);
export const apiAdminCareerCreate = (body: JobEdit) => client.post<never, { success: boolean; data: AdminJob }>(A, body);
export const apiAdminCareerUpdate = (id: string, body: JobEdit) => client.patch<never, { success: boolean; data: AdminJob }>(`${A}/${id}`, body);
export const apiAdminCareerOpen = (id: string) => client.post<never, { success: boolean; data: AdminJob }>(`${A}/${id}/open`);
export const apiAdminCareerClose = (id: string) => client.post<never, { success: boolean; data: AdminJob }>(`${A}/${id}/close`);
export const apiAdminCareerDelete = (id: string) => client.delete<never, { success: boolean }>(`${A}/${id}`);
