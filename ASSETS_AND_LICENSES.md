# Assets, Models, Audio & Licenses

## 1. 3D Venue, Architecture & Props
- **Auction Arena Architecture, Main Stage, Stairs & Handrails, Overhead IPL Arch, Auctioneer Podium, Broadcast LED Walls & Flanking Franchise Totems, Ten Semi-Circular Franchise Tables, Executive Swivel Chairs, Open Laptops, Printed Player Registers, Gooseneck Microphones, Mineral Water Bottles, Broadcast Camera Rigs & Overhead Lighting Trusses**:
  - **Source**: Custom procedural Three.js / React Three Fiber geometry & procedural high-resolution CanvasTexture PBR maps (dark walnut wood grain & bump map, woven deep navy ballroom carpet & bump map, IPL royal-blue architectural stage deck, tailored wool twill fabric weave, dermal skin tone texture, hair strand grain, laptop UI matrices, printed player dossier sheets, overhead arch banner, and live broadcast LED canvases) authored directly in this repository (`client/src/three/`).
  - **License**: Original project assets (MIT / project-owned).

## 2. 3D Human Characters (Auctioneer, Franchise Delegations, Camera Operators & Event Staff)
- **Current Implementation**: Structured procedural human figures (`client/src/three/HumanCharacter.tsx`) built with shaped Lathe blazer torsos, tailored collars/lapels/ties, matte PBR skin/hair/wool textures, natural non-emissive eyes, five-fingered hand silhouettes, and role-driven animations (`auctioneer`, `lead_rep`, `analyst`, `camera_op`, `staff`) including numbered IPL paddle raises, seated notebook/laptop gestures, camera panning, gavel strike, and celebration reactions.
- **Honest Asset Status**: Because no free CC0/MIT photogrammetry-scanned `.glb` models in tailored business attire were bundled locally, these procedural PBR-shaded human figures provide structured visual representation rather than motion-captured photogrammetry scans. Standard `GLTFLoader` support remains ready if bespoke `.glb` assets are placed under `client/public/models/`.

## 3. Team Branding & Official IPL Data
- **Franchise Crests**: Custom geometric vector crests (`client/src/components/FranchiseLogo.tsx`) using official franchise colors and initials (avoiding unverified copyrighted raster logo redistribution).
- **Player Statistics & Auction History**: Official BCCI/IPL 2026 Mini Auction (369 pool records, 173 retained players) and IPL 2025 Mega Auction (577 pool records, 46 retained players) records stored locally in SQLite/Prisma. Unavailable statistics remain `null` and render honestly as `"N/A"`.

## 4. Audio, Broadcast Music & Human Auctioneer Voice
- **Auctioneer Voice**: Event-driven queue via Web Speech API (`client/src/audio/auctioneerVoice.ts`) ranking local Neural / Natural HD human voices (`en-IN`, `en-GB`, `hi-IN`) with automatic music ducking and anti-duplicate speech protection.
- **Dynamic Broadcast Music & Sound Design**: Real-time Web Audio API synthesis (`client/src/audio/musicEngine.ts`, `client/src/audio/soundEngine.ts`) featuring an intensity-reactive background score (`IDLE`, `OPENING`, `INTRO`, `STAR_INTRO`, `BIDDING_CALM`, `BIDDING_COMPETITIVE`, `SUSPENSE`, `SOLD_ACCENT`), auditorium convolution hall reverb, indoor ballroom crowd murmur, subtle wooden bid cues, and an acoustic wooden gavel strike triggered exclusively on `PLAYER_SOLD`. Zero copyrighted broadcast audio files are bundled or ripped.
