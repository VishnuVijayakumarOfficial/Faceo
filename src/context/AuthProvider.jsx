import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

import { AuthContext } from './AuthContext';

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState(null);

  useEffect(() => {
    const getSession = async () => {
      const storedUser = localStorage.getItem('custom_auth_user');
      if (storedUser) {
        try {
          const parsed = JSON.parse(storedUser);
          if (parsed?.id === 'demo-user-id') {
            localStorage.removeItem('custom_auth_user');
          } else {
            setUser(parsed);
            setRole(parsed.role);
          }
        } catch {
          localStorage.removeItem('custom_auth_user');
        }
      }
      setLoading(false);
    };

    getSession();
  }, []);

  const signOut = async () => {
    localStorage.removeItem('custom_auth_user');
    setUser(null);
    setRole(null);
  };

  const selectEmployeeAccount = (empRecord) => {
    const userData = {
      id: empRecord.id,
      email: empRecord.email,
      admin_id: empRecord.admin_id || null,
      user_metadata: { full_name: empRecord.name },
      role: 'employee',
    };
    setUser(userData);
    setRole('employee');
    localStorage.setItem('custom_auth_user', JSON.stringify(userData));
    return empRecord;
  };

  const signInManually = async (email, password, expectedRole) => {
    const cleanEmail = (email || '').trim();
    const cleanPassword = password || '';

    if (!cleanEmail || !cleanPassword) {
      throw new Error('Please enter both email and password.');
    }

    if (expectedRole === 'admin') {
      const { data, error } = await supabase
        .from('admins')
        .select('*')
        .ilike('email', cleanEmail)
        .eq('password', cleanPassword)
        .limit(1);

      if (error) {
        console.error('Admin login error:', error);
        throw new Error(error.message || 'Unable to sign in. Please try again.');
      }

      const admin = Array.isArray(data) ? data[0] : data;
      if (admin) {
        const userData = {
          id: admin.id,
          email: admin.email,
          user_metadata: { full_name: admin.name },
          role: 'admin',
        };
        setUser(userData);
        setRole('admin');
        localStorage.setItem('custom_auth_user', JSON.stringify(userData));
        return admin;
      }
      throw new Error('Invalid admin email or password');
    }

    // Employee login: support the SAME email/password working across MULTIPLE admin/company sites
    const { data, error } = await supabase
      .from('employees')
      .select('*')
      .ilike('email', cleanEmail)
      .eq('password', cleanPassword);

    if (error) {
      console.error('Employee login error:', error);
      throw new Error(error.message || 'Unable to sign in. Please try again.');
    }

    const matches = Array.isArray(data) ? data : data ? [data] : [];
    if (matches.length === 0) {
      let wasDeleted = false;
      try {
        const raw = localStorage.getItem('farai_deleted_employees_v1');
        const deleted = raw ? JSON.parse(raw) : [];
        wasDeleted = Array.isArray(deleted) && deleted.some(
          (d) =>
            d.email?.toLowerCase() === cleanEmail.toLowerCase() ||
            (d.employee_id && d.employee_id.toLowerCase() === cleanEmail.toLowerCase())
        );
      } catch {
        // Ignore storage errors
      }
      if (wasDeleted) {
        throw new Error('404 — This account is not available');
      }
      throw new Error('Invalid employee email or password');
    }

    if (matches.length === 1) {
      return selectEmployeeAccount(matches[0]);
    }

    // Fetch admin names so the employee can pick which company/site to sign into
    const adminIds = Array.from(new Set(matches.map((m) => m.admin_id).filter(Boolean)));
    const adminMap = {};
    if (adminIds.length > 0) {
      const { data: adminsData } = await supabase
        .from('admins')
        .select('id, name, email')
        .in('id', adminIds);
      (adminsData || []).forEach((a) => {
        adminMap[a.id] = a.name || a.email || 'Company Site';
      });
    }

    const enriched = matches.map((emp) => ({
      ...emp,
      siteName: adminMap[emp.admin_id] || 'Company Site',
    }));

    return { needsSiteSelection: true, accounts: enriched };
  };

  return (
    <AuthContext.Provider
      value={{ user, role, loading, signOut, signInManually, selectEmployeeAccount }}
    >
      {children}
    </AuthContext.Provider>
  );
};
