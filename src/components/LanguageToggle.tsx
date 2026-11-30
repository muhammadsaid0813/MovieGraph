import { Globe } from 'lucide-react';
import { useMovieGraph } from '../context/MovieGraphContext';

export function LanguageToggle() {
  const { lang, setLang } = useMovieGraph();

  return (
    <div
      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#0E1320] p-1"
      role="group"
      aria-label="Language selector"
    >
      <Globe className="ml-1.5 mr-0.5 h-3.5 w-3.5 text-slate-400" />
      <button
        type="button"
        onClick={() => setLang('en')}
        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
          lang === 'en'
            ? 'bg-violet-600 text-white'
            : 'text-slate-400 hover:text-slate-100'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang('ru')}
        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
          lang === 'ru'
            ? 'bg-violet-600 text-white'
            : 'text-slate-400 hover:text-slate-100'
        }`}
      >
        RU
      </button>
    </div>
  );
}
