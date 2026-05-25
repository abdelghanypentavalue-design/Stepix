/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        arcade: {
          bg: '#0a0612',
          surface: '#120a1f',
          purple: '#6b21a8',
          violet: '#7c3aed',
          neon: '#a855f7',
          pink: '#ec4899',
          cyan: '#22d3ee',
          green: '#22c55e',
          red: '#ef4444',
          blue: '#3b82f6',
          white: '#f8fafc',
        },
      },
      fontFamily: {
        display: ['Orbitron', 'system-ui', 'sans-serif'],
        body: ['Rajdhani', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        neon: '0 0 20px rgba(168, 85, 247, 0.5), 0 0 40px rgba(168, 85, 247, 0.2)',
        'neon-sm': '0 0 10px rgba(168, 85, 247, 0.4)',
      },
      animation: {
        'pulse-neon': 'pulse-neon 2s ease-in-out infinite',
        glow: 'glow 1.5s ease-in-out infinite alternate',
      },
      keyframes: {
        'pulse-neon': {
          '0%, 100%': { opacity: '1', filter: 'brightness(1)' },
          '50%': { opacity: '0.85', filter: 'brightness(1.2)' },
        },
        glow: {
          from: { textShadow: '0 0 10px #a855f7, 0 0 20px #a855f7' },
          to: { textShadow: '0 0 20px #ec4899, 0 0 40px #a855f7' },
        },
      },
    },
  },
  plugins: [],
};
