'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';
import {
    DashboardIcon,
    BookmarkIcon,
    LogoutIcon,
    ExpandMoreIcon,
    DocumentIcon,
    FireIcon,
    PersonIcon,
    SettingsIcon,
    HelpIcon,
    StarIcon,
    MenuIcon,
    CloseIcon,
} from '@/components/icons';

interface HeaderProps {
    activePage?: 'problems' | 'games' | 'sprint' | 'dashboard' | 'submissions' | 'bookmarks';
}

export default function Header({ activePage }: HeaderProps) {
    const { user, logout } = useAuth();
    const router = useRouter();
    const [showUserMenu, setShowUserMenu] = useState(false);
    const [showMobileMenu, setShowMobileMenu] = useState(false);
    const userMenuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
                setShowUserMenu(false);
            }
        };

        if (showUserMenu) {
            document.addEventListener('mousedown', handleClickOutside);
        } else {
            document.removeEventListener('mousedown', handleClickOutside);
        }

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [showUserMenu]);

    const handleLogout = async () => {
        await logout();
        router.push('/');
    };

    const getUserInitials = () => {
        if (!user?.name) return 'U';
        const names = user.name.split(' ');
        if (names.length >= 2) return `${names[0][0]}${names[1][0]}`.toUpperCase();
        return names[0][0].toUpperCase();
    };

    return (
        <header className="bg-[#0a0a0a]/90 backdrop-blur-md border-b border-[#1f1f1f]/50 sticky top-0 z-[100]">
            <div className="w-full px-6 lg:px-12">
                <div className="flex items-center justify-between h-16">
                    {/* Logo & Nav */}
                    <div className="flex items-center gap-10">
                        <Link href="/" className="flex items-center gap-3 group">
                            <div className="relative w-10 h-10">
                                <Image
                                    src="/logo-final.png"
                                    alt="Logo"
                                    fill
                                    className="object-contain"
                                />
                            </div>
                            <div className="hidden sm:block">
                                <span className="text-xl font-bold text-white">PrepLeague</span>
                                <p className="text-[10px] text-neutral-500 font-medium -mt-0.5">SSC CGL Preparation</p>
                            </div>
                        </Link>

                        <nav className="hidden lg:flex items-center gap-1">
                            <Link
                                href="/problems"
                                className={`px-5 py-2 text-sm font-medium rounded-full transition-colors ${activePage === 'problems'
                                    ? 'text-amber-500 bg-amber-500/10 font-semibold'
                                    : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
                                    }`}
                            >
                                Problems
                            </Link>
                            <Link
                                href="/sprint"
                                className={`px-5 py-2 text-sm font-medium rounded-full transition-colors ${activePage === 'sprint'
                                    ? 'text-amber-500 bg-amber-500/10 font-semibold'
                                    : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
                                    }`}
                            >
                                Sprint Mode
                            </Link>
                            {/* <Link
                                href="/games"
                                className={`px-5 py-2 text-sm font-medium rounded-full transition-colors ${activePage === 'games'
                                    ? 'text-amber-500 bg-amber-500/10 font-semibold'
                                    : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
                                    }`}
                            >
                                Games
                            </Link> */}
                            <Link
                                href="/dashboard"
                                className={`px-5 py-2 text-sm font-medium rounded-full transition-colors ${activePage === 'dashboard'
                                    ? 'text-amber-500 bg-amber-500/10 font-semibold'
                                    : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
                                    }`}
                            >
                                Dashboard
                            </Link>
                        </nav>
                    </div>

                    {/* Stats & User */}
                    <div className="flex items-center gap-4 sm:gap-6">
                        {/* Mobile Menu Toggle */}
                        <button 
                            className="lg:hidden p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-xl transition-colors"
                            onClick={() => setShowMobileMenu(true)}
                            aria-label="Open mobile menu"
                        >
                            <MenuIcon sx={{ fontSize: '1.5rem' }} />
                        </button>

                        {user ? (
                            <>
                                <div className="hidden md:flex items-center gap-3">
                                    {/* Solved Stats Pill */}
                                    <Link
                                        href="/submissions"
                                        className="group relative flex items-center gap-2 px-4 py-2 bg-emerald-500/10 border border-emerald-500/20 rounded-full hover:bg-emerald-500/15 hover:border-emerald-500/30 transition-all cursor-pointer"
                                    >
                                        <div className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse"></div>
                                        <span className="text-xs font-semibold text-emerald-400">
                                            {user.totalSolved === 0 ? (
                                                "🎯 Start Solving!"
                                            ) : user.totalQuestions >= user.totalSolved ? (
                                                `${user.totalSolved}/${user.totalQuestions} Solved (${Math.round(user.totalSolved / user.totalQuestions * 100)}%)`
                                            ) : (
                                                `${user.totalSolved} Solved`
                                            )}
                                        </span>
                                        {/* Tooltip */}
                                        <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 px-4 py-2 bg-[#1f1f1f] border border-[#2b2b2b] text-neutral-200 text-xs font-medium rounded-2xl shadow-[0_4px_20px_rgba(0,0,0,0.4)] opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50">
                                            {user.totalSolved === 0
                                                ? "You haven't solved any questions yet. Start your journey today!"
                                                : `You've solved ${user.totalSolved} questions. Keep going!`}
                                        </div>
                                    </Link>

                                    {/* Streak Stats Pill */}
                                    <Link
                                        href="/dashboard"
                                        className="group relative flex items-center gap-2 px-4 py-2 bg-orange-500/10 border border-orange-500/20 rounded-full hover:bg-orange-500/15 hover:border-orange-500/30 transition-all cursor-pointer"
                                    >
                                        <span className="text-sm">🔥</span>
                                        <span className="text-xs font-semibold text-orange-400">
                                            {user.streak === 0 ? (
                                                "Build Your Streak!"
                                            ) : (
                                                <>
                                                    {user.streak} Day Streak {user.streak >= 7 && "⚡"}
                                                </>
                                            )}
                                        </span>
                                        {/* Tooltip */}
                                        <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 px-4 py-2 bg-[#1f1f1f] border border-[#2b2b2b] text-neutral-200 text-xs font-medium rounded-2xl shadow-[0_4px_20px_rgba(0,0,0,0.4)] opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50">
                                            {user.streak === 0
                                                ? "Solve at least 1 question today to start your streak!"
                                                : `${user.streak}-day streak! Solve 1 question today to maintain it`}
                                        </div>
                                    </Link>
                                </div>

                                <div className="relative" ref={userMenuRef}>
                                    <button
                                        onClick={() => setShowUserMenu(!showUserMenu)}
                                        className="flex items-center gap-3 p-1.5 hover:bg-neutral-800 rounded-xl transition-colors"
                                    >
                                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-white text-sm font-bold overflow-hidden">
                                            {user?.avatar_url ? (
                                                <img src={user.avatar_url} alt={user.name} className="w-full h-full object-cover" />
                                            ) : (
                                                getUserInitials()
                                            )}
                                        </div>
                                        <div className="hidden sm:block text-left">
                                            <p className="text-sm font-medium text-neutral-200 leading-tight">{user?.name}</p>
                                            <p className="text-[11px] text-neutral-500">{user?.targetExam?.replace('_', ' ') || 'SSC CGL'}</p>
                                        </div>
                                        <ExpandMoreIcon sx={{ fontSize: '1.1rem' }} className="text-neutral-500 hidden sm:block" />
                                    </button>

                                    <AnimatePresence>
                                        {showUserMenu && (
                                            <motion.div
                                                initial={{ opacity: 0, y: -10, scale: 0.95 }}
                                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                                exit={{ opacity: 0, y: -10, scale: 0.95 }}
                                                transition={{ duration: 0.2 }}
                                                className="absolute right-0 top-full mt-2 w-60 bg-[#141414] border border-[#1f1f1f] rounded-[24px] shadow-[0_10px_40px_rgba(0,0,0,0.7)] z-50 overflow-hidden"
                                            >
                                                <div className="px-4 py-3 bg-[#1f1f1f]/50 border-b border-[#1f1f1f]">
                                                <p className="text-sm font-medium text-white">{user?.name}</p>
                                                <p className="text-xs text-neutral-500">{user?.email}</p>
                                            </div>
                                            <div className="py-1">

                                                <Link href="/dashboard" className="flex items-center gap-3 px-4 py-2.5 text-sm text-neutral-400 hover:bg-neutral-800 hover:text-white transition-colors">
                                                    <DashboardIcon sx={{ fontSize: '1.1rem' }} />
                                                    Dashboard
                                                </Link>
                                                <Link href="/submissions" className="flex items-center gap-3 px-4 py-2.5 text-sm text-neutral-400 hover:bg-neutral-800 hover:text-white transition-colors">
                                                    <DocumentIcon sx={{ fontSize: '1.1rem' }} />
                                                    My Submissions
                                                </Link>
                                                <Link href="/bookmarks" className="flex items-center gap-3 px-4 py-2.5 text-sm text-neutral-400 hover:bg-neutral-800 hover:text-white transition-colors">
                                                    <BookmarkIcon sx={{ fontSize: '1.1rem' }} />
                                                    Bookmarks
                                                </Link>
                                                <Link href="/sprint/history" className="flex items-center gap-3 px-4 py-2.5 text-sm text-neutral-400 hover:bg-neutral-800 hover:text-white transition-colors group">
                                                    <FireIcon sx={{ fontSize: '1.1rem' }} className="text-orange-500 group-hover:animate-pulse" />
                                                    Sprint History
                                                </Link>

                                                <div className="h-px bg-[#1f1f1f] my-1 mx-4"></div>

                                                <Link href="/profile" className="flex items-center gap-3 px-4 py-2.5 text-sm text-neutral-400 hover:bg-neutral-800 hover:text-white transition-colors">
                                                    <PersonIcon sx={{ fontSize: '1.1rem' }} />
                                                    My Profile
                                                </Link>
                                                <Link href="/settings" className="block px-4 py-2.5 text-sm text-neutral-400 hover:bg-neutral-800 hover:text-white">Settings</Link>
                                                {/* <Link href="/support" className="flex items-center gap-3 px-4 py-2.5 text-sm text-neutral-400 hover:bg-neutral-800 hover:text-white transition-colors">
                                                    <HelpIcon sx={{ fontSize: '1.1rem' }} />
                                                    Help & Support
                                                </Link> */}
                                            </div>

                                            <div className="border-t border-[#1f1f1f] py-1">
                                                <button onClick={handleLogout} className="flex items-center gap-3 px-4 py-2.5 text-sm text-rose-400 hover:bg-neutral-800 transition-colors w-full">
                                                    <LogoutIcon sx={{ fontSize: '1.1rem' }} />
                                                    Sign Out
                                                </button>
                                            </div>
                                            </motion.div>
                                        )}
                                    </AnimatePresence>
                                </div>
                            </>
                        ) : (
                            <div className="flex items-center gap-4">
                                <Link
                                    href="/login"
                                    className="hidden sm:block text-sm font-medium text-neutral-400 hover:text-white transition-colors"
                                >
                                    Log In
                                </Link>
                                <Link
                                    href="/register"
                                    className="px-5 py-2.5 bg-white text-black text-sm font-bold rounded-xl hover:bg-neutral-200 transition-colors shadow-lg shadow-white/5"
                                >
                                    Get Started
                                </Link>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Mobile Navigation Drawer */}
            <AnimatePresence>
                {showMobileMenu && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[100] lg:hidden"
                    >
                        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowMobileMenu(false)} />
                        <motion.div
                            initial={{ x: '100%' }}
                            animate={{ x: 0 }}
                            exit={{ x: '100%' }}
                            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                            className="absolute right-0 top-0 bottom-0 w-64 bg-[#1a1a1a] shadow-2xl flex flex-col border-l border-neutral-800"
                        >
                            <div className="flex items-center justify-between p-6 border-b border-neutral-800">
                            <span className="text-lg font-bold text-white">Menu</span>
                            <button onClick={() => setShowMobileMenu(false)} className="text-neutral-400 hover:text-white p-1" aria-label="Close menu">
                                <CloseIcon />
                            </button>
                        </div>
                        <nav className="flex flex-col p-4 gap-2">
                            <Link href="/problems" onClick={() => setShowMobileMenu(false)} className={`px-4 py-3 text-sm font-medium rounded-xl transition-colors ${activePage === 'problems' ? 'text-amber-500 bg-amber-500/10' : 'text-neutral-300 hover:bg-neutral-800'}`}>Problems</Link>
                            <Link href="/sprint" onClick={() => setShowMobileMenu(false)} className={`px-4 py-3 text-sm font-medium rounded-xl transition-colors ${activePage === 'sprint' ? 'text-amber-500 bg-amber-500/10' : 'text-neutral-300 hover:bg-neutral-800'}`}>Sprint Mode</Link>
                            <Link href="/dashboard" onClick={() => setShowMobileMenu(false)} className={`px-4 py-3 text-sm font-medium rounded-xl transition-colors ${activePage === 'dashboard' ? 'text-amber-500 bg-amber-500/10' : 'text-neutral-300 hover:bg-neutral-800'}`}>Dashboard</Link>
                        </nav>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </header >
    );
}
