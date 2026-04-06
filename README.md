# SubPro - Professional Subtitle Studio

AI-powered subtitle translation with video preview, translation memory, and quality checks.

## Features

- **Multi-format Support**: SRT, ASS, VTT, LRC
- **AI Translation**: NVIDIA NIM, OpenAI, Mistral, Cohere, xAI, Custom LLM
- **Video Preview**: Real-time subtitle sync with video player
- **Translation Memory**: Fuzzy matching for consistent translations
- **Quality Checker**: Reading speed, character limits, timing validation
- **Batch Processing**: Translate multiple files simultaneously
- **Export Options**: Multiple formats with customizable naming
- **PWA Support**: Works offline with service worker
- **Dark Mode**: Beautiful light and dark themes
- **Responsive**: Works on desktop, tablet, and mobile

## Getting Started

### Prerequisites

- Node.js >= 20.9.0
- npm or yarn

### Installation

```bash
git clone https://github.com/YOUR_USERNAME/subpro.git
cd subpro
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Production Build

```bash
npm run build
npm start
```

### Static Export (GitHub Pages)

```bash
npm run build:export
```

## Supported Languages

English, Arabic, French, Spanish, German, Chinese, Japanese, Korean, Portuguese, Russian, Turkish, Hindi, Italian, Dutch, Polish, Swedish, and more.

## API Providers

| Provider | Default Model | Notes |
|----------|--------------|-------|
| NVIDIA NIM | meta/llama-3.3-70b-instruct | Free tier available |
| OpenAI | gpt-4o-mini | Best quality |
| Mistral AI | mistral-large-latest | Fast and accurate |
| Cohere | command-r-plus | Great for multilingual |
| xAI Grok | grok-3-latest | Fast responses |
| Custom LLM | Any | OpenAI-compatible endpoints |

## Deployment

### GitHub Pages

```bash
npm run build:export
```

### Docker

```bash
docker build -t subpro .
docker run -p 3000:3000 subpro
```

## License

MIT
