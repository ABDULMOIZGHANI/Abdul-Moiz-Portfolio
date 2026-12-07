import type { Metadata } from "next";
import { getProjects, getVideos, site, siteUrl } from "@/lib/content";
import { VIDEO_GROUPS, type Video, type VideoGroup } from "@/lib/types";
import SiteShell from "@/components/SiteShell";
import Frame from "@/components/Frame";
import VideoGrid, { Player } from "@/components/VideoSection";
import { driveEmbed, thumbPath } from "@/lib/video";
import { CtaFrame } from "@/components/sections";

export const revalidate = 3600;

const title = "Video Portfolio — Pixar-Style Ads, AI UGC Ads & Reels";
const description = `Video work by ${site.short}: Pixar-style 3D animated ads, AI UGC ads, AI films, ad edits and short-form reels for Meta, TikTok, Instagram and YouTube Shorts.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/video" },
  openGraph: { title, description, url: "/video", type: "website" },
  twitter: { card: "summary_large_image", title, description },
};

const groupInfo: Record<string, { id: string; h: string; d: string }> = {
  "Pixar-style ads": { id: "f-pixar", h: "Pixar-style ads, told as stories.", d: "3D animated, character-led ads for vertical feeds — a story and a hook up front, bold captions, and a product moment that lands." },
  "AI UGC ads": { id: "f-ugc", h: "AI UGC ads that feel real.", d: "Realistic AI-generated, creator-style ads — presenters, testimonials and mini dramas edited like native social content." },
  "AI video": { id: "f-ai", h: "AI video, directed with intent.", d: "AI-generated visuals directed, cut, graded and sound-designed into one continuous mood — from prompt and storyboard to final cut." },
  "Ad films": { id: "f-ads", h: "Ad films, built to sell.", d: "Commercial edits for products and brands — paced for attention, graded for desire, finished for broadcast and social." },
  Reels: { id: "f-reels", h: "Reels, made to loop.", d: "Vertical short-form edits tuned for social — a hook in the first second, beat-matched cuts, and a finish that earns the replay." },
};

function GroupFrame({ g, n }: { g: { id: string; name: VideoGroup; h: string; d: string; items: Video[] }; n: number }) {
  return (
    <Frame id={g.id} label={`${g.name} — Prototype`}>
      <div className="fin">
        <div className="fhead rv">
          <div><div className="kicker"><b>{String(n).padStart(2, "0")}</b> {g.name}</div><h2>{g.h}</h2></div>
          <p>{g.d}</p>
        </div>
        <div className="rv"><VideoGrid videos={g.items} tall={g.name === "Reels"} /></div>
      </div>
    </Frame>
  );
}

export default async function VideoPage() {
  const [projects, videos] = await Promise.all([getProjects(), getVideos()]);
  // The featured film gets its own frame, so it isn't repeated in its group's grid.
  const featured = videos.find((v) => v.featured);
  const groups = VIDEO_GROUPS.map((g) => ({ name: g, ...groupInfo[g], items: videos.filter((v) => v.group === g && v !== featured) })).filter((g) => g.items.length);

  // Page order: Pixar-style ads, AI UGC ads, then the featured film and the remaining sections.
  const lead = groups.filter((g) => g.name === "Pixar-style ads" || g.name === "AI UGC ads");
  const rest = groups.filter((g) => !lead.includes(g));
  const sections = [
    ...lead.map((g) => ({ id: g.id, label: g.name })),
    ...(featured ? [{ id: "f-featured", label: "Featured film" }] : []),
    ...rest.map((g) => ({ id: g.id, label: g.name })),
  ];

  const frames = [{ id: "f-video-intro", label: "Overview" }, ...sections, { id: "f-cta", label: "Start a project" }];
  const abs = (u: string) => (u.startsWith("http") ? u : `${siteUrl}${u}`);

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: title,
      description,
      url: `${siteUrl}/video`,
      author: { "@type": "Person", name: site.name, url: siteUrl },
      mainEntity: {
        "@type": "ItemList",
        itemListElement: videos.map((v, i) => ({
          "@type": "ListItem",
          position: i + 1,
          item: {
            "@type": "VideoObject",
            name: v.title,
            description: v.description || `${v.group} — ${v.category}`,
            ...(v.src
              ? { contentUrl: abs(v.src), thumbnailUrl: v.poster ? abs(v.poster) : undefined }
              : { thumbnailUrl: `${siteUrl}${thumbPath(v.driveId)}`, embedUrl: driveEmbed(v.driveId) }),
            ...(v.duration ? { duration: v.duration } : {}),
            ...(v.uploadDate ? { uploadDate: v.uploadDate } : {}),
            genre: v.group,
            creator: { "@type": "Person", name: site.name },
          },
        })),
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: siteUrl },
        { "@type": "ListItem", position: 2, name: "Video editing", item: `${siteUrl}/video` },
      ],
    },
  ];

  return (
    <SiteShell active="video" frames={frames} counts={{ projects: projects.length, videos: videos.length }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <Frame id="f-video-intro" label="Overview — Video editing">
        <div className="fin">
          <nav className="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span>/</span><span aria-current="page">Video editing</span></nav>
          <h1 className="page-h1">Video editing, cut with intent.</h1>
          <p className="lede">
            I direct, generate and edit video — Pixar-style animated ads, AI UGC ads, AI films, ad spots and short-form reels — from storyboard to final cut.
          </p>
          <div className="jump">
            {sections.map((s) => {
              const g = groups.find((x) => x.id === s.id);
              return (
                <a key={s.id} className="btn" href={`#${s.id}`}>{s.label}{g && <span className="mono" style={{ color: "var(--ink-3)" }}>{String(g.items.length).padStart(2, "0")}</span>}</a>
              );
            })}
          </div>
        </div>
      </Frame>

      {lead.map((g, i) => <GroupFrame key={g.id} g={g} n={i + 1} />)}

      {featured && (
        <Frame id="f-featured" label="Featured film — Prototype">
          <div className="fin">
            <div className="fhead rv">
              <div><div className="kicker"><b>★</b> Featured · {featured.category}</div><h2>{featured.title}</h2></div>
              <p>{featured.description}</p>
            </div>
            <div className="rv"><Player v={featured} big /></div>
          </div>
        </Frame>
      )}

      {rest.map((g, i) => <GroupFrame key={g.id} g={g} n={lead.length + i + 1} />)}

      <CtaFrame title="Need a video like this?" text="Brand films, ads or a batch of reels — send a brief and I'll come back with ideas and a timeline." />
    </SiteShell>
  );
}
