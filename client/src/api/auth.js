import { disconnectSocket } from "./socket";
import api from './axios';
import { announceSessionLogin, rotateClientSessionId } from './session';

const toApiError = (error, fallback) => {
  const data = error.response?.data;
  const err = new Error(data?.message || error.message || fallback);
  err.status = error.response?.status;
  err.errors = data?.errors;
  return err;
};

export const loginUser = async (email, password, rememberMe = false) => {
  try {

    rotateClientSessionId();

    localStorage.removeItem('token');
    localStorage.removeItem('researcher');

    const res = await api.post('/auth/login', { email, password, rememberMe });
    const data = res.data?.data || res.data;

    if (data.user?.role) {
      localStorage.setItem('role', data.user.role);
      localStorage.setItem('collection', 'users');
    }
    if (data.user?.id != null) announceSessionLogin({ accountId: data.user.id, collection: 'users' });
    return data;
  } catch (error) {
    throw toApiError(error, 'Login failed');
  }
};

export const contactAdministrator = async (request) => {
  try {
    const response = await api.post("/auth/contact-administrator", request);
    return response.data?.data || response.data;
  } catch (error) {
    throw toApiError(error, "Could not send your request.");
  }
};
 

export const registerResearcher = async (formData) => {
  try {
    const response = await api.post('/researchers/register', {
      firstName: formData.firstName,
      lastName: formData.lastName, 
      email: formData.email,
      phone: formData.phone || '',
      institution: formData.institution || '',
      discipline: formData.discipline || '',
      qualification: formData.qualification || '',
      bio: formData.bio || '',
      password: formData.password,
    });

        const data = response.data.data || response.data;

    return data;
  } catch (error) {
    throw toApiError(error, 'Registration failed');
  }
};


export const verifyResearcherEmail = async (token, email) => {
  try {
    const response = await api.post('/researchers/verify-email', {
      token,
      email,
    });
        const data = response.data.data || response.data;
    return data;
  } catch (error) {
    throw error.response?.data || { message: 'Email verification failed' };
  }
};


export const loginResearcher = async (email, password, rememberMe = false) => {
  try {
    rotateClientSessionId();
    const response = await api.post('/researchers/login', {
      email,
      password,
      rememberMe,
    });

        const data = response.data.data || response.data;

    if (data.researcher?.id != null) announceSessionLogin({ accountId: data.researcher.id, collection: 'researchers' });

    if (data.researcher) {
      localStorage.setItem('role', data.researcher.role || 'researcher');
      localStorage.setItem('collection', 'researchers');
      localStorage.setItem('researcher', JSON.stringify(data.researcher));
    }

    return data;

    

  } catch (error) {
    throw toApiError(error, 'Login failed');
  }
};


export const getResearcherProfile = async () => {
  try {
    const response = await api.get('/researchers/me');
        const data = response.data.data || response.data;
    if (data.researcher) {
      localStorage.setItem('researcher', JSON.stringify(data.researcher));
    }

    return data;

  } catch (error) {

    throw error.response?.data || { message: 'Failed to fetch profile' };
  }
};


export const updateResearcherProfile = async (updates) => {
  try {
    const response = await api.patch('/researchers/profile', updates);
   
        const data = response.data.data || response.data;
   
    if (data.researcher) {
      localStorage.setItem('researcher', JSON.stringify(data.researcher));
    }
    return data;
  } catch (error) {
    throw error.response?.data || { message: 'Failed to update profile' };
  }
};




export const changeResearcherPassword = async (
  currentPassword,
  newPassword,
  confirmPassword
) => {
  try {
    const response = await api.patch('/researchers/change-password', {
      currentPassword,
      newPassword,
      confirmPassword,
    });

        const data = response.data.data || response.data;

    return data;
  } catch (error) {
    throw error.response?.data || { message: 'Password change failed' };
  }
};

export const forgotResearcherPassword = async (email) => {
  try {
    const response = await api.post('/researchers/forgot-password', {
      email,
    });

        const data = response.data.data || response.data;
    return data;
  } catch (error) {
    throw error.response?.data || { message: 'Password reset request failed' };
  }
};


export const resetResearcherPassword = async (
  token,
  email,
  password,
  confirmPassword
) => {
  try {
    const response = await api.post('/researchers/reset-password', {
      token,
      email,
      password,
      confirmPassword,
    });

        const data = response.data.data || response.data;
    return data;
  } catch (error) {
    throw error.response?.data || { message: 'Password reset failed' };
  }
};

export const logout = async () => {
  disconnectSocket();
  try {
    await api.post('/researchers/logout');
  } catch {
    // Cookie clear is best-effort; still wipe local session state.
  }
  localStorage.removeItem('token');
  localStorage.removeItem('role');
  localStorage.removeItem('collection');
  localStorage.removeItem('researcher');
};



export const isAuthenticated = () => {
  return !!localStorage.getItem('role');
};

export const getToken = () => null;


export const getUserRole = () => {
  return localStorage.getItem('role');
};

export const isResearcher = () => {
  return localStorage.getItem('collection') === 'researchers';
};


export const getCachedResearcherProfile = () => {
  const cached = localStorage.getItem('researcher');
  return cached ? JSON.parse(cached) : null;
};


export const isAdmin = () => {
  const role = getUserRole();
  return role === 'admin' || role === 'superadmin';
};

export const isReviewer = () => {
  const role = getUserRole();
  return ['reviewer', 'admin', 'superadmin'].includes(role);
};


export const canManageReviewers = () => {
  return isAdmin();
};

export const getUserDisplayName = () => {
  const profile = getCachedResearcherProfile();
  if (!profile) return 'User';
  return `${profile.firstName || ''} ${profile.lastName || ''}`.trim() || 'User';
};


export default {
  // Generic
  loginUser,
  contactAdministrator,

  // Researcher auth
  registerResearcher,
  verifyResearcherEmail,
  loginResearcher,

  // Profile
  getResearcherProfile,
  updateResearcherProfile,

  // Password
  changeResearcherPassword,
  forgotResearcherPassword,
  resetResearcherPassword,

  // Session
  logout,
  isAuthenticated,
  getToken,
  getUserRole,
  isResearcher,
  isAdmin,
  isReviewer,
  canManageReviewers,
  getCachedResearcherProfile,
  getUserDisplayName,
};
