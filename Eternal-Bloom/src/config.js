export const config = {
  recipientName: '',
  senderName: '',
  openingMessage: 'Something special for you...',
  title: 'For You, My Love',
  mainMessage: 'If I could give you a flower for every time you made me smile, you would have an endless garden.',
  closingMessage: 'These flowers will never fade, just like the way I feel about you.',
  flowerCount: 3,
  colors: {
    background: '#03030D', crimson: '#78001C', scarlet: '#FF1744',
    highlight: '#FF4D6D', rim: '#FFF5F7', gold: '#FFD700', amber: '#FF9500',
    emerald: '#087F5B', leaf: '#39FF88', cyan: '#00D9FF'
  },
  particles: { desktop: 112000, mobile: 39000, low: 24000 },
  bloomStrength: 0.46,
  animationDuration: 13.2,
  cameraRotationSpeed: 0.07,
  music: { enabled: true, path: 'assets/music/background.mp3', volume: 0.45 },
  hearts: true,
  garden: {
    butterflyCount: 4, flapSpeed: 1, landingInterval: 17, butterflySensitivity: 0.48,
    butterflies: [
      { color: '#2979ff', edge: '#93e4ff', palette: 3 },
      { color: '#f578aa', edge: '#ffcada', palette: 1 },
      { color: '#ff9d29', edge: '#ffe0a0', palette: 4 },
      { color: '#a375f0', edge: '#e7c3ff', palette: 2 }
    ],
    fireflies: 22, wind: 0.11, petalMotion: 0.030, colorDuration: 2.65, idleColorCycle: false,
    palettes: [
      { name: 'Crimson Love', colors: ['#78001C', '#FF1744', '#FF6B81'] },
      { name: 'Rose Pink', colors: ['#AD1457', '#FF4081', '#FFD1DC'] },
      { name: 'Royal Purple', colors: ['#4A148C', '#A855F7', '#E9D5FF'] },
      { name: 'Ocean Blue', colors: ['#123C91', '#2979FF', '#81D4FA'] },
      { name: 'Golden Sunset', colors: ['#E65100', '#FFB300', '#FFF3B0'] },
      { name: 'Moonlight White', colors: ['#AAB8D0', '#F4F7FF', '#FFFFFF'] }
    ],
    ripple: 0.72, displacement: 0.034, trail: 0.72, dew: true, fallingInterval: 21,
    surprise: "Even in a garden full of flowers, I'd still choose you.",
    cameraDamping: 7, mobile: { butterflies: 3, fireflies: 12, trailCapacity: 160 }
  },
  touch: {
    stem: { stiffness: 51, damping: 4.3, limit: 0.62 },
    head: { stiffness: 81, damping: 7, limit: 0.37 },
    petal: { stiffness: 38, damping: 4.7, limit: 0.34 },
    leaf: { stiffness: 42, damping: 6, limit: 0.13 },
    petalRadius: 0.77
  }
};