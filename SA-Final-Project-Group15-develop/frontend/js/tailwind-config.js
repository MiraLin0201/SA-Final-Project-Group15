// 每次進入網頁均預設淺色模式，不套用上一次的深色設定。
document.documentElement.classList.remove('dark');
document.documentElement.setAttribute('data-theme', 'light');

tailwind.config = {
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        estateIvory: '#FBF9F5',
        champagneCream: '#F4EFE6',
        espresso: '#231F20',
        taupeMuted: '#686058',
        antiqueGold: '#A68A5B',
        antiqueGoldDark: '#8B7145',
        antiqueGoldLight: '#D8C8AE',
        botanicalSage: '#4E6354',
        botanicalSageDark: '#3B4D40',
        burgundyAlert: '#8C3B3B',
        hairline: '#E4DDD1',
        darkBg: '#09090B',
        darkCard: '#18181B',
        darkSurface: '#27272A',
        darkBorder: '#3F3F46'
      },
      fontFamily: {
        garamond: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        serif: ['"Noto Serif TC"', 'Georgia', 'serif'],
        sans: ['"Noto Sans TC"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace']
      },
      boxShadow: {
        estate: '0 12px 32px -12px rgba(35, 31, 32, 0.08)',
        estateHover: '0 18px 40px -14px rgba(166, 138, 91, 0.22)',
        drawer: '-16px 0 48px -12px rgba(35, 31, 32, 0.18)'
      }
    }
  }
};
