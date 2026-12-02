import React, { useState } from 'react';
import {
  Copy,
  Film,
  FolderOpen,
  Layers,
  Plus,
  Smartphone,
  Monitor,
  Square,
  Trash2,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import { PROJECT_TEMPLATES, type TemplateDefinition } from '../engine/sampleMedia';
import type { AspectRatio, EditorProject, FrameRatePreset, ResolutionPreset } from '../types/editor';

interface HomeScreenProps {
  projects: EditorProject[];
  onCreateBlank: (
    name: string,
    aspectRatio: AspectRatio,
    resolution: ResolutionPreset,
    fps: FrameRatePreset,
    proxyMode: boolean
  ) => void;
  onCreateFromTemplate: (tpl: TemplateDefinition) => void;
  onOpenProject: (project: EditorProject) => void;
  onDuplicateProject: (project: EditorProject) => void;
  onDeleteProject: (projectId: string) => void;
}

type HomeTab = 'all' | 'templates' | 'drafts' | 'recent';

const ASPECT_OPTIONS: Array<{ id: AspectRatio; label: string; desc: string; icon: React.ReactNode }> = [
  { id: '9:16', label: '9:16 Portrait', desc: 'Reels · Shorts · TikTok', icon: <Smartphone className="w-4 h-4" /> },
  { id: '16:9', label: '16:9 Landscape', desc: 'YouTube · Cinema', icon: <Monitor className="w-4 h-4" /> },
  { id: '1:1', label: '1:1 Square', desc: 'Feed · Carousel', icon: <Square className="w-4 h-4" /> },
  { id: '4:5', label: '4:5 Social', desc: 'Vertical Feed', icon: <Smartphone className="w-4 h-4" /> },
  { id: '21:9', label: '21:9 Scope', desc: 'Anamorphic Wide', icon: <Film className="w-4 h-4" /> },
];

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getProjectDurationLabel(p: EditorProject): string {
  if (!p.clips.length) return '00:00';
  const maxEnd = Math.max(...p.clips.map((c) => c.timelineStart + c.duration));
  const mins = Math.floor(maxEnd / 60);
  const secs = Math.floor(maxEnd % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  projects,
  onCreateBlank,
  onCreateFromTemplate,
  onOpenProject,
  onDuplicateProject,
  onDeleteProject,
}) => {
  const [activeTab, setActiveTab] = useState<HomeTab>('all');
  const [showNewModal, setShowNewModal] = useState(false);
  const [newName, setNewName] = useState('Untitled Edit');
  const [newRatio, setNewRatio] = useState<AspectRatio>('9:16');
  const [newRes, setNewRes] = useState<ResolutionPreset>('1080p');
  const [newFps, setNewFps] = useState<FrameRatePreset>(60);
  const [newProxy, setNewProxy] = useState(false);

  const drafts = projects.filter((p) => p.isDraft);
  const recent = projects.filter((p) => !p.isDraft);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateBlank(newName, newRatio, newRes, newFps, newProxy);
    setShowNewModal(false);
  };

  return (
    <div className="min-h-screen bg-[#08090C] text-[#F4F5F7] flex flex-col">
      {/* Three-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-[#08090C]/95 backdrop-blur-md border-b border-white/[0.07] px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
        <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          ALFA EDITOR PRO
        </span>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {(
            [
              ['all', 'Studio'],
              ['templates', 'Templates'],
              ['drafts', 'Drafts'],
              ['recent', 'Recent Projects'],
            ] as Array<[HomeTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`whitespace-nowrap shrink-0 py-1.5 transition-colors border-b-2 ${
                activeTab === id
                  ? 'text-cyan-400 border-cyan-400'
                  : 'text-zinc-400 border-transparent hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>New Project</span>
          </button>
        </div>
      </header>

      {/* Mobile Tab Bar */}
      <div className="md:hidden flex items-center gap-2 px-4 py-2.5 border-b border-white/[0.06] overflow-x-auto">
        {(
          [
            ['all', 'Studio'],
            ['templates', 'Templates'],
            ['drafts', 'Drafts'],
            ['recent', 'Recent'],
          ] as Array<[HomeTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              activeTab === id
                ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40'
                : 'text-zinc-400 hover:text-white bg-[#101217]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-8 space-y-12">
        {/* Hero Studio Launch Strip */}
        {activeTab === 'all' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-7 bg-[#101217] border border-white/[0.07] rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <p className="text-xs font-medium text-cyan-400 tracking-wide">
                  Multi-Track Browser &amp; Mobile Studio
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white text-balance leading-tight">
                  Frame-accurate editing, grading, and 4K export directly in your browser.
                </h1>
                <p className="text-sm sm:text-base text-zinc-400 max-w-xl leading-relaxed">
                  Edit portrait or landscape timelines with unlimited video and audio tracks, 105+ visual effects, 54 color grading presets, chroma key, keyframes, and Gemini auto-captions.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowNewModal(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Blank Project</span>
                </button>
                <button
                  type="button"
                  onClick={() => onCreateFromTemplate(PROJECT_TEMPLATES[0])}
                  className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#171A21] hover:bg-[#1E222B] border border-white/[0.08] text-white font-medium text-sm transition-colors whitespace-nowrap shrink-0"
                >
                  <Play className="w-4 h-4 text-cyan-400" />
                  <span>Load Sample Reel</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#101217] border border-white/[0.07] rounded-2xl p-6 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-white">Quick Aspect Start</h2>
                <span className="text-xs text-zinc-500">1080p · 60 fps</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {ASPECT_OPTIONS.slice(0, 4).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onCreateBlank(`New ${opt.id} Edit`, opt.id, '1080p', 60, false)}
                    className="flex flex-col items-start gap-1.5 p-3.5 min-h-[44px] rounded-xl bg-[#171A21] hover:bg-[#1E232E] border border-white/[0.06] hover:border-cyan-500/40 text-left transition-colors"
                  >
                    <div className="flex items-center gap-2 text-cyan-400">
                      {opt.icon}
                      <span className="text-sm font-semibold text-white">{opt.label}</span>
                    </div>
                    <span className="text-xs text-zinc-400">{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Templates Section */}
        {(activeTab === 'all' || activeTab === 'templates') && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-bold text-white">Templates</h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Multi-track presets with synthesized audio stems, beat markers, and keyframes
                </p>
              </div>
              <span className="text-xs text-zinc-500 tabular-nums">{PROJECT_TEMPLATES.length} templates</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {PROJECT_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onCreateFromTemplate(tpl)}
                  className="group bg-[#101217] border border-white/[0.07] hover:border-cyan-500/50 rounded-xl overflow-hidden text-left transition-colors flex flex-col"
                >
                  <div className="relative aspect-video bg-[#171A21] overflow-hidden">
                    <img
                      src={tpl.coverUrl}
                      alt={tpl.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
                    <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between">
                      <span className="text-xs font-mono text-zinc-200 tabular-nums">
                        {tpl.aspectRatio} · {tpl.durationLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300">
                        <Sparkles className="w-3.5 h-3.5" />
                        Use
                      </span>
                    </div>
                  </div>
                  <div className="p-4 space-y-1">
                    <h3 className="font-display text-sm font-semibold text-white group-hover:text-cyan-300 transition-colors">
                      {tpl.name}
                    </h3>
                    <p className="text-xs text-zinc-400 line-clamp-2">{tpl.subtitle}</p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Recent Projects */}
        {(activeTab === 'all' || activeTab === 'recent') && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">Recent Projects</h2>
              <span className="text-xs text-zinc-500 tabular-nums">{recent.length} saved</span>
            </div>

            {recent.length === 0 ? (
              <div className="bg-[#101217] border border-white/[0.06] rounded-xl p-8 text-center space-y-3">
                <FolderOpen className="w-8 h-8 text-zinc-500 mx-auto" />
                <p className="text-sm text-zinc-300">No recent completed edits yet.</p>
                <p className="text-xs text-zinc-500">
                  Start from a template or create a new project; your edits autosave automatically.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {recent.map((proj) => (
                  <ProjectCard
                    key={proj.id}
                    project={proj}
                    onOpen={() => onOpenProject(proj)}
                    onDuplicate={() => onDuplicateProject(proj)}
                    onDelete={() => onDeleteProject(proj.id)}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* Draft Projects */}
        {(activeTab === 'all' || activeTab === 'drafts') && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">Draft Projects</h2>
              <span className="text-xs text-zinc-500 tabular-nums">{drafts.length} drafts</span>
            </div>

            {drafts.length === 0 ? (
              <div className="bg-[#101217] border border-white/[0.06] rounded-xl p-8 text-center space-y-3">
                <Layers className="w-8 h-8 text-zinc-500 mx-auto" />
                <p className="text-sm text-zinc-300">No active drafts in storage.</p>
                <button
                  type="button"
                  onClick={() => setShowNewModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-[#171A21] hover:bg-[#1E222B] border border-white/[0.08] text-xs font-medium text-white"
                >
                  <Plus className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Start New Draft</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {drafts.map((proj) => (
                  <ProjectCard
                    key={proj.id}
                    project={proj}
                    onOpen={() => onOpenProject(proj)}
                    onDuplicate={() => onDuplicateProject(proj)}
                    onDelete={() => onDeleteProject(proj.id)}
                  />
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* New Project Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#101217] border border-white/[0.1] rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
              <h2 className="font-display text-base font-bold text-white">New Editing Project</h2>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-6 space-y-5">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-300">Project Title</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#08090C] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-cyan-500"
                  placeholder="Enter project name"
                  required
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-zinc-300">Canvas Aspect Ratio</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {ASPECT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setNewRatio(opt.id)}
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        newRatio === opt.id
                          ? 'bg-cyan-500/15 border-cyan-500 text-white'
                          : 'bg-[#08090C] border-white/[0.08] text-zinc-400 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        {opt.icon}
                        <span>{opt.id}</span>
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-0.5 truncate">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-300">Timeline Resolution</label>
                  <select
                    value={newRes}
                    onChange={(e) => setNewRes(e.target.value as ResolutionPreset)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#08090C] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-cyan-500"
                  >
                    <option value="720p">720p HD</option>
                    <option value="1080p">1080p Full HD</option>
                    <option value="2K">2K QHD</option>
                    <option value="4K">4K Ultra HD</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-300">Frame Rate</label>
                  <select
                    value={newFps}
                    onChange={(e) => setNewFps(Number(e.target.value) as FrameRatePreset)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#08090C] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-cyan-500"
                  >
                    <option value={24}>24 fps (Cinema)</option>
                    <option value={30}>30 fps (Standard)</option>
                    <option value={60}>60 fps (Smooth)</option>
                    <option value={120}>120 fps (High Speed)</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center justify-between p-3.5 rounded-xl bg-[#08090C] border border-white/[0.07] cursor-pointer">
                <div>
                  <div className="text-xs font-medium text-white">Proxy Editing Mode</div>
                  <div className="text-[11px] text-zinc-400">
                    Scales live preview to 50% for smooth playback on low-RAM Android devices
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={newProxy}
                  onChange={(e) => setNewProxy(e.target.checked)}
                  className="w-4 h-4 accent-cyan-500"
                />
              </label>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 min-h-[40px] rounded-xl text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 min-h-[40px] rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs transition-colors"
                >
                  Open Studio
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

interface ProjectCardProps {
  project: EditorProject;
  onOpen: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

const ProjectCard: React.FC<ProjectCardProps> = ({ project, onOpen, onDuplicate, onDelete }) => {
  return (
    <div className="bg-[#101217] border border-white/[0.07] hover:border-cyan-500/40 rounded-xl overflow-hidden flex flex-col transition-colors">
      <button
        type="button"
        onClick={onOpen}
        className="relative aspect-video bg-[#171A21] text-left overflow-hidden group"
      >
        {project.thumbnailUrl ? (
          <img
            src={project.thumbnailUrl}
            alt={project.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#141820] to-[#0B0D12]">
            <Film className="w-9 h-9 text-zinc-600" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-xs font-mono text-zinc-200 tabular-nums">
          <span>
            {project.settings.aspectRatio} · {project.settings.resolution}
          </span>
          <span>{getProjectDurationLabel(project)}</span>
        </div>
      </button>

      <div className="p-4 flex items-center justify-between gap-3">
        <button type="button" onClick={onOpen} className="min-w-0 text-left flex-1">
          <h3 className="font-display text-sm font-semibold text-white truncate">{project.name}</h3>
          <p className="text-xs text-zinc-400 mt-0.5 truncate">
            {project.clips.length} clips · {formatDate(project.updatedAt)}
          </p>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onDuplicate}
            title="Duplicate Project"
            className="p-2 min-w-[36px] min-h-[36px] rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 flex items-center justify-center"
          >
            <Copy className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            title="Delete Project"
            className="p-2 min-w-[36px] min-h-[36px] rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
