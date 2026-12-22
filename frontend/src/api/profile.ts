import { authorizedJsonRequest } from './httpClient';

export type UserRole = 'student' | 'admin';

export interface UserProfile {
  id: string;
  display_name: string | null;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export interface MeResponse {
  profile: UserProfile;
  user: {
    id: string;
    email: string;
  };
}

export interface UpdateProfileResponse {
  profile: UserProfile;
}

export async function fetchMyProfile(
  accessToken: string,
  signal?: AbortSignal
): Promise<MeResponse> {
  return authorizedJsonRequest<MeResponse>('/api/me', accessToken, {
    method: 'GET',
    signal,
  });
}

export async function updateMyDisplayName(
  accessToken: string,
  displayName: string | null,
  signal?: AbortSignal
): Promise<UserProfile> {
  const response = await authorizedJsonRequest<UpdateProfileResponse>(
    '/api/me',
    accessToken,
    {
      method: 'PATCH',
      body: { display_name: displayName },
      signal,
    }
  );
  return response.profile;
}
