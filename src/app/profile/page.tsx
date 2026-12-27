'use client';

import React, { useEffect, useState, useRef } from 'react';
import Header from '@/components/layout/Header';
import { useAuth } from '@/contexts/AuthContext';
import { motion, AnimatePresence } from 'framer-motion';
import { CloseIcon, EyeIcon, EyeOffIcon, UploadIcon } from '@/components/icons';
import { CustomSelect } from '@/components/ui/CustomSelect';
import Link from 'next/link';
import Image from 'next/image';
import { useToast } from '@/contexts/ToastContext';
import { practiceFetch } from '@/lib/practice-browser';
import AccountData from './AccountData';

type ProfileDraft = { name: string; targetYear: number; dailyQuantGoal: string; dailyReasoningGoal: string };
const headers = { 'Content-Type': 'application/json' };
const studyPreferencesId = 'study-preferences';

function profileDraft(user: NonNullable<ReturnType<typeof useAuth>['user']>): ProfileDraft {
    const currentYear = new Date().getFullYear();
    return {
        name: user.name,
        targetYear: Math.min(currentYear + 5, Math.max(currentYear, user.targetYear)),
        dailyQuantGoal: String(user.dailyQuantGoal),
        dailyReasoningGoal: String(user.dailyReasoningGoal),
    };
}

export default function ProfilePage() {
    const { user, loading, refreshUser } = useAuth();
    const [editMode, setEditMode] = useState<'profile' | 'goals' | null>(null);
    const isEditingProfile = editMode === 'profile';
    const [isLoading, setIsLoading] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [formData, setFormData] = useState<ProfileDraft>({ name: '', targetYear: new Date().getFullYear(), dailyQuantGoal: '5', dailyReasoningGoal: '5' });
    const { success, error } = useToast();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const goalsLinkOpened = useRef(false);
    const [showChangePassword, setShowChangePassword] = useState(false);
    const [passwordData, setPasswordData] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
    const [isChangingPassword, setIsChangingPassword] = useState(false);
    const [showCurrentPassword, setShowCurrentPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [passwordErrors, setPasswordErrors] = useState({ current: '', new: '', confirm: '' });

    function startEditing() {
        if (!user) return;
        setFormData(profileDraft(user));
        setEditMode('profile');
    }

    useEffect(() => {
        if (loading || !user) return;
        let frame: number;
        function openGoalsFromHash() {
            window.cancelAnimationFrame(frame);
            if (window.location.hash !== `#${studyPreferencesId}`) {
                goalsLinkOpened.current = false;
                return;
            }
            if (goalsLinkOpened.current || !user) return;
            frame = window.requestAnimationFrame(() => {
                goalsLinkOpened.current = true;
                setFormData(profileDraft(user));
                setEditMode('goals');
                document.getElementById(studyPreferencesId)?.scrollIntoView({ block: 'start' });
            });
        }
        openGoalsFromHash();
        window.addEventListener('hashchange', openGoalsFromHash);
        return () => {
            window.cancelAnimationFrame(frame);
            window.removeEventListener('hashchange', openGoalsFromHash);
        };
    }, [loading, user]);

    async function handleSave(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!user || !editMode || isLoading || isUploading) return;
        const name = formData.name.trim();
        if (isEditingProfile && !name) { error('Enter your name.'); return; }
        const dailyQuantGoal = Number(formData.dailyQuantGoal);
        const dailyReasoningGoal = Number(formData.dailyReasoningGoal);
        const { targetYear } = formData;
        setIsLoading(true);
        let changed = false;
        try {
            if (isEditingProfile && name !== user.name) {
                await practiceFetch('/api/user/profile', { method: 'PUT', headers, body: JSON.stringify({ name }) });
                changed = true;
            }
            if (dailyQuantGoal !== user.dailyQuantGoal || dailyReasoningGoal !== user.dailyReasoningGoal || (isEditingProfile && targetYear !== user.targetYear)) {
                await practiceFetch('/api/user/settings', { method: 'PUT', headers, body: JSON.stringify({ dailyQuantGoal, dailyReasoningGoal, targetYear }) });
                changed = true;
            }
            success(isEditingProfile ? 'Profile updated successfully!' : 'Goals saved.');
            setEditMode(null);
        } catch (reason) {
            error(reason instanceof Error ? reason.message : 'Failed to update profile.');
        } finally {
            if (changed) await refreshUser();
            setIsLoading(false);
        }
    }

    const editActions = (
        <div className="flex items-center gap-3">
            <button
                type="button" onClick={() => setEditMode(null)} disabled={isLoading || isUploading}
                className="px-4 py-2 text-neutral-400 hover:text-white text-sm font-bold transition-all rounded-full hover:bg-[#141414]"
            >
                Cancel
            </button>
            <button
                type="submit" form="profile-edit" disabled={isLoading || isUploading}
                className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-black text-sm font-bold rounded-full transition-all disabled:opacity-50 flex items-center gap-2"
            >
                {isLoading && <span className="w-3 h-3 border-2 border-black/30 border-t-black rounded-full animate-spin" />}
                {editMode === 'goals' ? 'Save Goals' : 'Save Changes'}
            </button>
        </div>
    );

    async function handleAvatarUpload(event: React.ChangeEvent<HTMLInputElement>) {
        const input = event.currentTarget;
        const file = input.files?.[0];
        if (!file || isUploading || isLoading) return;
        const data = new FormData();
        data.append('file', file);
        setIsUploading(true);
        try {
            await practiceFetch('/api/user/upload-avatar', { method: 'POST', body: data });
            await refreshUser();
            success('Profile photo updated.');
        } catch (reason) {
            error(reason instanceof Error ? reason.message : 'Upload failed.');
        } finally {
            input.value = '';
            setIsUploading(false);
        }
    }

    function closePassword() {
        if (isChangingPassword) return;
        setShowChangePassword(false);
        setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
        setPasswordErrors({ current: '', new: '', confirm: '' });
        setShowCurrentPassword(false);
        setShowNewPassword(false);
    }

    async function handleChangePassword(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (isChangingPassword) return;
        const { currentPassword, newPassword, confirmPassword } = passwordData;
        if (newPassword !== confirmPassword) {
            setPasswordErrors({ current: '', new: '', confirm: 'New passwords must match.' });
            return;
        }
        setPasswordErrors({ current: '', new: '', confirm: '' });
        setIsChangingPassword(true);
        try {
            await practiceFetch('/api/auth/change-password', { method: 'POST', headers, body: JSON.stringify({ currentPassword, newPassword }) });
            success('Password changed successfully.');
            closePassword();
        } catch (reason) {
            if (reason instanceof Error && reason.message === 'Incorrect current password') {
                setPasswordErrors({ current: reason.message, new: '', confirm: '' });
            } else {
                error(reason instanceof Error ? reason.message : 'Failed to change password.');
            }
        } finally { setIsChangingPassword(false); }
    }

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-neutral-200 font-sans selection:bg-amber-500/30">
            <Header activePage="dashboard" />

            <main className="max-w-5xl mx-auto px-6 py-8">
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5 }}
                >
                    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
                        <div>
                            <h1 className="text-2xl font-bold text-white mb-1">Profile Settings</h1>
                            <p className="text-sm text-neutral-400">Manage your personal information and account settings.</p>
                        </div>
                        {user && !editMode && (
                            <button
                                onClick={startEditing}
                                className="px-5 py-2.5 bg-[#141414] hover:bg-[#1f1f1f] text-white text-sm font-bold rounded-full transition-all border border-[#1f1f1f] hover:border-neutral-700"
                            >
                                Edit Profile
                            </button>
                        )}
                        {user && isEditingProfile && editActions}
                    </header>

                    {loading ? <p role="status" className="text-sm text-neutral-400">Loading profile…</p>
                        : !user ? <Link href="/login?redirect=%2Fprofile" className="text-amber-400">Sign in to edit your profile</Link>
                        : <>
                        <form id="profile-edit" onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                        {/* LEFT COLUMN */}
                        <div className="lg:col-span-5 flex flex-col">
                            {/* Account Information Card */}
                            <section className="bg-[#141414] border border-[#1f1f1f] rounded-[24px] p-6 flex flex-col">
                                <h2 className="text-xs font-bold text-neutral-500 uppercase tracking-widest mb-6">Account Information</h2>

                                <div className="flex flex-col gap-4">
                                    {/* Avatar */}
                                    <div className="flex justify-center mb-2">
                                        <div className="relative group w-28 h-28">
                                            <div className="w-full h-full rounded-[24px] bg-[#1f1f1f] flex items-center justify-center text-4xl font-bold text-white overflow-hidden border border-[#2b2b2b]">
                                                {user.avatar_url ? (
                                                    <Image unoptimized width={112} height={112} src={user.avatar_url} alt="Avatar" className="w-full h-full object-cover" />
                                                ) : (
                                                    user?.name?.[0]?.toUpperCase() || 'U'
                                                )}
                                            </div>
                                            {isEditingProfile && (
                                                <button
                                                    type="button" aria-label="Upload profile photo" onClick={() => fileInputRef.current?.click()}
                                                    disabled={isUploading || isLoading}
                                                    className="absolute inset-0 bg-black/60 opacity-100 sm:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-all flex items-center justify-center rounded-[24px] cursor-pointer backdrop-blur-sm"
                                                >
                                                    {isUploading ? (
                                                        <div className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                                    ) : (
                                                        <UploadIcon className="w-8 h-8 text-white" />
                                                    )}
                                                </button>
                                            )}
                                            <input type="file" ref={fileInputRef} onChange={handleAvatarUpload} accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" />
                                        </div>
                                    </div>

                                    {/* Form Fields */}
                                    <div className="space-y-4">
                                        <div>
                                            <label htmlFor="profile-name" className="block text-xs font-bold text-neutral-400 mb-1.5">Full Name</label>
                                            {isEditingProfile ? (
                                                <input
                                                    type="text"
                                                    id="profile-name" required maxLength={100} autoComplete="name" value={formData.name}
                                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                                    className="w-full bg-[#1f1f1f] border border-[#2b2b2b] rounded-2xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500 transition-colors"
                                                />
                                            ) : (
                                                <div className="px-4 py-2.5 bg-[#0a0a0a] border border-transparent rounded-2xl text-sm text-white font-medium">
                                                    {user?.name}
                                                </div>
                                            )}
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-neutral-400 mb-1.5">Email Address</label>
                                            <div className="px-4 py-2.5 bg-[#0a0a0a] border border-transparent rounded-2xl text-sm text-neutral-400 font-mono truncate">
                                                {user?.email}
                                            </div>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-neutral-400 mb-1.5">Password</label>
                                            <div className="flex flex-wrap gap-2 items-center justify-between px-4 py-2.5 bg-[#0a0a0a] border border-transparent rounded-2xl">
                                                <span className="text-neutral-400 font-mono tracking-widest text-sm">••••••••</span>
                                                <button
                                                    type="button" onClick={() => setShowChangePassword(true)}
                                                    className="text-xs font-bold text-neutral-300 hover:text-white transition-colors bg-[#1f1f1f] hover:bg-[#2b2b2b] px-3 py-1.5 rounded-full shrink-0"
                                                >
                                                    Change Password
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </section>
                        </div>

                        {/* RIGHT COLUMN */}
                        <div className="lg:col-span-7 flex flex-col gap-6">
                            {/* Academic Target Card */}
                            <section className="bg-[#141414] border border-[#1f1f1f] rounded-[24px] p-6">
                                <h2 className="text-xs font-bold text-neutral-500 uppercase tracking-widest mb-6">Exam Configuration</h2>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                    <div>
                                        <label className="block text-xs font-bold text-neutral-400 mb-1.5">Target Exam</label>
                                        <div className="px-4 py-2.5 bg-[#0a0a0a] border border-transparent rounded-2xl text-sm text-white font-medium">
                                                {user?.targetExam?.replace('_', ' ') || 'SSC CGL'}
                                            </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-neutral-400 mb-1.5">Target Year</label>
                                        {isEditingProfile ? (
                                            <div className="relative">
                                            <CustomSelect
                                                value={formData.targetYear.toString()}
                                                onChange={(val) => setFormData({ ...formData, targetYear: parseInt(val) })}
                                                options={Array.from({ length: 6 }, (_, i) => new Date().getFullYear() + i).map(y => ({ value: y.toString(), label: y.toString() }))}
                                                className="w-full"
                                            />
                                            </div>
                                        ) : (
                                            <div className="px-4 py-2.5 bg-[#0a0a0a] border border-transparent rounded-2xl text-sm text-white font-medium">
                                                {user?.targetYear || new Date().getFullYear()}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </section>

                            {/* Daily Goals Card */}
                            <section id={studyPreferencesId} className="bg-[#141414] border border-[#1f1f1f] rounded-[24px] p-6 scroll-mt-20">
                                <h2 className="text-xs font-bold text-neutral-500 uppercase tracking-widest mb-6">Daily Practice Goals</h2>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                    <div className="bg-[#1f1f1f] rounded-[20px] p-5">
                                        <label htmlFor="quant-goal" className="block text-xs font-bold text-amber-500 uppercase tracking-widest mb-4">Quant Target</label>
                                        <div className="flex items-center gap-3">
                                            {editMode ? (
                                                <input
                                                    id="quant-goal" type="number"
                                                    required min="5"
                                                    max="100"
                                                    value={formData.dailyQuantGoal}
                                                    onChange={(e) => setFormData({ ...formData, dailyQuantGoal: e.target.value })}
                                                    className="w-20 bg-[#0a0a0a] border border-[#2b2b2b] rounded-xl px-3 py-2 text-center text-white focus:border-amber-500 focus:outline-none font-bold"
                                                />
                                            ) : (
                                                <span className="text-3xl font-black text-white">{user?.dailyQuantGoal || 5}</span>
                                            )}
                                            <span className="text-xs text-neutral-400 font-medium leading-tight">Questions <br/>Per Day</span>
                                        </div>
                                    </div>

                                    <div className="bg-[#1f1f1f] rounded-[20px] p-5">
                                        <label htmlFor="reasoning-goal" className="block text-xs font-bold text-violet-400 uppercase tracking-widest mb-4">Reasoning Target</label>
                                        <div className="flex items-center gap-3">
                                            {editMode ? (
                                                <input
                                                    id="reasoning-goal" type="number"
                                                    required min="5"
                                                    max="100"
                                                    value={formData.dailyReasoningGoal}
                                                    onChange={(e) => setFormData({ ...formData, dailyReasoningGoal: e.target.value })}
                                                    className="w-20 bg-[#0a0a0a] border border-[#2b2b2b] rounded-xl px-3 py-2 text-center text-white focus:border-violet-500 focus:outline-none font-bold"
                                                />
                                            ) : (
                                                <span className="text-3xl font-black text-white">{user?.dailyReasoningGoal || 5}</span>
                                            )}
                                            <span className="text-xs text-neutral-400 font-medium leading-tight">Questions <br/>Per Day</span>
                                        </div>
                                    </div>
                                </div>
                                {editMode === 'goals' && <div className="mt-4 flex justify-end">{editActions}</div>}
                            </section>
                        </div>
                        </form>
                        <AccountData />
                        </>}
                </motion.div>

                {/* Change Password Modal */}
                <AnimatePresence>
                    {showChangePassword && (
                        <>
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                onClick={closePassword}
                                className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50"
                            />
                            <motion.div role="dialog" aria-modal="true" aria-labelledby="password-title"
                                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                                className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm h-fit max-h-[calc(100%-2rem)] overflow-y-auto bg-[#141414] border border-[#1f1f1f] rounded-[24px] shadow-2xl z-50 flex flex-col p-6"
                            >
                                <div className="flex justify-between items-center mb-6">
                                    <h3 id="password-title" className="text-xl font-bold text-white">Change Password</h3>
                                    <button type="button" aria-label="Close password dialog" onClick={closePassword} className="text-neutral-400 hover:text-white transition-colors bg-[#1f1f1f] hover:bg-[#2b2b2b] p-2 rounded-full">
                                        <CloseIcon className="w-5 h-5" />
                                    </button>
                                </div>

                                <form onSubmit={handleChangePassword} className="space-y-4">
                                    <div className="relative">
                                        <label htmlFor="current-password" className="block text-xs font-semibold text-neutral-500 mb-1.5 uppercase">Current Password</label>
                                        <div className="relative">
                                            <input
                                                type={showCurrentPassword ? "text" : "password"}
                                                id="current-password" autoComplete="current-password" required maxLength={128} value={passwordData.currentPassword}
                                                onChange={(e) => {
                                                    setPasswordData({ ...passwordData, currentPassword: e.target.value });
                                                    if (passwordErrors.current) setPasswordErrors(prev => ({ ...prev, current: '' }));
                                                }}
                                                className={`w-full bg-[#0a0a0a] border ${passwordErrors.current ? 'border-rose-500 focus:border-rose-500' : 'border-[#1f1f1f] focus:border-amber-500'} rounded-2xl px-4 py-3 text-sm text-white focus:outline-none transition-all pr-10`}
                                                placeholder="Enter current password"
                                            />
                                            <button
                                                type="button"
                                                aria-label={showCurrentPassword ? "Hide current password" : "Show current password"} onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white transition-colors p-1"
                                            >
                                                {showCurrentPassword ? <EyeOffIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                                            </button>
                                        </div>
                                        {passwordErrors.current && (
                                            <p className="text-xs text-rose-500 mt-1">{passwordErrors.current}</p>
                                        )}
                                        <div className="flex justify-end mt-1">
                                            <Link href="/forgot-password" className="text-xs text-amber-500 hover:underline">
                                                Forgot Password?
                                            </Link>
                                        </div>
                                    </div>

                                    <div>
                                        <label htmlFor="new-password" className="block text-xs font-semibold text-neutral-500 mb-1.5 uppercase">New Password</label>
                                        <div className="relative">
                                            <input
                                                type={showNewPassword ? "text" : "password"}
                                                id="new-password" autoComplete="new-password" required minLength={6} maxLength={72} value={passwordData.newPassword}
                                                onChange={(e) => {
                                                    setPasswordData({ ...passwordData, newPassword: e.target.value });
                                                    if (passwordErrors.new) setPasswordErrors(prev => ({ ...prev, new: '' }));
                                                }}
                                                className={`w-full bg-[#0a0a0a] border ${passwordErrors.new ? 'border-rose-500 focus:border-rose-500' : 'border-[#1f1f1f] focus:border-amber-500'} rounded-2xl px-4 py-3 text-sm text-white focus:outline-none transition-all pr-10`}
                                                placeholder="Min. 6 characters"
                                            />
                                            <button
                                                type="button"
                                                aria-label={showNewPassword ? "Hide new password" : "Show new password"} onClick={() => setShowNewPassword(!showNewPassword)}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white transition-colors p-1"
                                            >
                                                {showNewPassword ? <EyeOffIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                                            </button>
                                        </div>
                                        {passwordErrors.new && (
                                            <p className="text-xs text-rose-500 mt-1">{passwordErrors.new}</p>
                                        )}
                                    </div>

                                    <label className="block">
                                        <span className="mb-1.5 block text-xs font-semibold uppercase text-neutral-500">Confirm New Password</span>
                                        <input
                                            type={showNewPassword ? 'text' : 'password'}
                                            autoComplete="new-password"
                                            required
                                            minLength={6}
                                            maxLength={72}
                                            value={passwordData.confirmPassword}
                                            onChange={event => {
                                                setPasswordData({ ...passwordData, confirmPassword: event.target.value });
                                                if (passwordErrors.confirm) setPasswordErrors(previous => ({ ...previous, confirm: '' }));
                                            }}
                                            aria-invalid={Boolean(passwordErrors.confirm)}
                                            className="w-full rounded-2xl border border-[#1f1f1f] bg-[#0a0a0a] px-4 py-3 text-sm text-white outline-none focus:border-amber-500"
                                        />
                                        {passwordErrors.confirm && <span role="alert" className="mt-1 block text-xs text-rose-500">{passwordErrors.confirm}</span>}
                                    </label>

                                    <button
                                        type="submit"
                                        disabled={isChangingPassword}
                                        className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-full transition-all disabled:opacity-50 mt-4"
                                    >
                                        {isChangingPassword ? 'Updating...' : 'Update Password'}
                                    </button>
                                </form>
                            </motion.div>
                        </>
                    )}
                </AnimatePresence>

            </main>
        </div>
    );
}
