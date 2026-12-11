import {
  normalizeResults,
  normalizeScene,
  officialCadAssetMetaJsonWithoutSourceEntities,
} from "@luxsim/project-io";
import { OfficialEmbedClickToPlay } from "@/components/embed/OfficialEmbedClickToPlay";
import { OfficialEmbedUnavailable } from "@/components/embed/OfficialEmbedUnavailable";
import { ViewOnlyProject } from "@/components/editor/ViewOnlyProject";
import { officialEmbedTokenFromParam } from "@/lib/official-embed";
import { loadPublicShareByToken } from "@/lib/load-public-share";
import { prisma } from "@/lib/prisma";

type Props = { params: Promise<{ token: string }> };

export default async function EmbedProjectPage({ params }: Props) {
  const { token: rawToken } = await params;
  const token = officialEmbedTokenFromParam(rawToken);
  if (!token) return <OfficialEmbedUnavailable />;

  const project = await loadPublicShareByToken(token);
  if (!project) return <OfficialEmbedUnavailable />;

  const rawScene = JSON.parse(project.sceneJson);
  const scene = normalizeScene(rawScene);
  const results = normalizeResults(
    project.resultsJson ? JSON.parse(project.resultsJson) : null,
    scene
  );
  const usedIds = [
    ...new Set([...scene.fixtureLibraryIds, ...scene.instances.map((i) => i.luminaireId)]),
  ];
  const luminaires = usedIds.length
    ? await prisma.luminaire.findMany({
        where: { orgId: project.orgId, id: { in: usedIds } },
        select: {
          id: true,
          name: true,
          sourceFormat: true,
          originalName: true,
          watts: true,
          lumens: true,
          origin: true,
          libraryFamily: true,
          libraryBeamDeg: true,
          photometricJson: true,
        },
      })
    : [];

  return (
    <OfficialEmbedClickToPlay projectName={project.name}>
      <ViewOnlyProject
        token={token}
        projectId={project.id}
        name={project.name}
        scene={scene}
        results={results}
        embed
        assets={project.assets.map((a) => ({
          id: a.id,
          kind: a.kind,
          fileName: a.fileName,
          metaJson: officialCadAssetMetaJsonWithoutSourceEntities(a.metaJson),
          createdAt: a.createdAt.toISOString(),
        }))}
        luminaires={luminaires.map((l) => {
          let photometric = null;
          try {
            photometric = l.photometricJson ? JSON.parse(l.photometricJson) : null;
          } catch {
            photometric = null;
          }
          return {
            id: l.id,
            name: l.name,
            sourceFormat: l.sourceFormat,
            originalName: l.originalName,
            watts: l.watts,
            lumens: l.lumens,
            origin: l.origin,
            libraryFamily: l.libraryFamily,
            libraryBeamDeg: l.libraryBeamDeg,
            photometric,
          };
        })}
      />
    </OfficialEmbedClickToPlay>
  );
}
