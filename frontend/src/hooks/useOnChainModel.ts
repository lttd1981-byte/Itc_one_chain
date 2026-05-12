import { useMemo, useEffect, useState, useCallback } from 'react';
import { useSuiClient, useSuiClientQuery } from '@mysten/dapp-kit';
import { decodeSuiString } from '../utils/sui-utils';

export type JobStatus = 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export interface CertificateRecord {
  id?: string;
  digest: string;
  title: string;
  studentId: string;
  studentName: string;
  issueDate: string;
  imageUrl?: string;
  publicUrl?: string;
  recipient?: string;
  time: string;
}

export interface JobRecord {
  id?: string;
  digest: string;
  title: string;
  employer?: string;
  student?: string;
  reward: string;
  status: JobStatus;
  certificateId?: string;
  time: string;
}

export interface OnChainModel {
  certificates: CertificateRecord[];
  jobs: JobRecord[];
  approvals: CertificateRecord[];
  refresh: () => void;
  loading: boolean;
}

export function useOnChainModel(packageId?: string): OnChainModel {
  const moduleName = 'job_manager';
  const certModuleName = 'contractsitc_onchain_resume';
  const client = useSuiClient();

  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [certObjects, setCertObjects] = useState<Record<string, { imageUrl?: string; publicUrl?: string; fields?: any }>>({});
  const [digestToObjectId, setDigestToObjectId] = useState<Record<string, string>>({});
  const [certObjectsLoading, setCertObjectsLoading] = useState(true);

  // ── Hook 1: certificate events (these DO work via MoveModule) ─────────
  const certEvents = useSuiClientQuery(
    'queryEvents',
    {
      query: { MoveModule: { package: packageId || '', module: certModuleName } },
      limit: 100,
      order: 'descending' as const,
    },
    { enabled: !!packageId },
  );

  // ── Fetch Jobs via queryTransactionBlocks + multiGetObjects ───────────
  useEffect(() => {
    if (!packageId) return;

    const fetchJobs = async () => {
      setJobsLoading(true);
      try {
        const txResult = await client.queryTransactionBlocks({
          filter: {
            MoveFunction: {
              package: packageId,
              module: moduleName,
              function: 'create_job',
            },
          },
          options: { showObjectChanges: true },
          limit: 50,
          order: 'descending',
        });

        const jobObjectIds: string[] = [];
        const jobType = `${packageId}::${moduleName}::Job`;

        for (const tx of txResult.data) {
          const changes = (tx as any).objectChanges || [];
          for (const change of changes) {
            if (change.type === 'created' && change.objectType === jobType) {
              jobObjectIds.push(change.objectId);
            }
          }
        }

        if (jobObjectIds.length === 0) {
          setJobs([]);
          setJobsLoading(false);
          return;
        }

        const objects = await client.multiGetObjects({
          ids: jobObjectIds,
          options: { showContent: true, showType: true },
        });

        const statusMap: Record<number, JobStatus> = {
          0: 'OPEN',
          1: 'IN_PROGRESS',
          2: 'COMPLETED',
          3: 'CANCELLED',
        };

        const parsedJobs: JobRecord[] = objects
          .filter((obj) => obj.data?.content?.dataType === 'moveObject')
          .map((obj) => {
            const fields = (obj.data!.content as any).fields;
            return {
              id: obj.data!.objectId,
              digest: obj.data!.digest,
              title: fields?.title || 'Untitled Job',
              employer: fields?.employer,
              student: fields?.student || undefined,
              reward: String(fields?.reward || 0),
              status: statusMap[fields?.status ?? 0] || 'OPEN',
              certificateId: fields?.certificate_id || undefined,
              time: 'On-chain',
            };
          });

        setJobs(parsedJobs);
      } catch (err) {
        console.error('Failed to fetch jobs:', err);
        setJobs([]);
      } finally {
        setJobsLoading(false);
      }
    };

    fetchJobs();
  }, [packageId, client, moduleName]);

  // ── Fetch Certificate Objects via queryTransactionBlocks ──────────────
  useEffect(() => {
    if (!packageId) return;

    const fetchCertificateObjects = async () => {
      setCertObjectsLoading(true);
      try {
        // Query transactions that called mint_certificate to get object IDs
        const txResult = await client.queryTransactionBlocks({
          filter: {
            MoveFunction: {
              package: packageId,
              module: certModuleName,
              function: 'mint_certificate',
            },
          },
          options: { showObjectChanges: true },
          limit: 50,
          order: 'descending',
        });

        const objectIds: string[] = [];
        const newDigestToObjectId: Record<string, string> = {};
        const certType = `${packageId}::${certModuleName}::ITCCertificate`;

        for (const tx of txResult.data) {
          const changes = (tx as any).objectChanges || [];
          for (const change of changes) {
            if (change.type === 'created' && (change.objectType === certType || change.objectType?.includes('ITCCertificate'))) {
              objectIds.push(change.objectId);
              newDigestToObjectId[tx.digest] = change.objectId;
            }
          }
        }

        // Also check if any object_id is already in events (as a fallback)
        const rawMinted = certEvents.data?.data || [];
        for (const e of rawMinted) {
          const oid = (e as any).parsedJson?.object_id;
          if (oid) {
            objectIds.push(oid);
            newDigestToObjectId[(e as any).id?.txDigest] = oid;
          }
        }

        const uniqueIds = Array.from(new Set(objectIds)).filter(Boolean);
        if (uniqueIds.length === 0) {
          setCertObjects({});
          setDigestToObjectId({});
          return;
        }

        const objects = await client.multiGetObjects({
          ids: uniqueIds,
          options: { showContent: true, showType: true },
        });

        const next: Record<string, { imageUrl?: string; publicUrl?: string; fields?: any }> = {};
        for (const obj of objects) {
          const objectId = obj.data?.objectId;
          const fields = (obj.data?.content as any)?.fields;
          if (!objectId || !fields) continue;
          next[objectId] = {
            imageUrl: decodeSuiString(fields.image_url || fields.imageUrl),
            publicUrl:
              decodeSuiString(fields.public_url || fields.publicUrl || fields.website_url || fields.websiteUrl) ||
              decodeSuiString(fields.image_url || fields.imageUrl),
            fields
          };
        }

        setCertObjects(next);
        setDigestToObjectId(newDigestToObjectId);
      } catch (err) {
        console.error('Failed to fetch certificate objects:', err);
        setCertObjects({});
      } finally {
        setCertObjectsLoading(false);
      }
    };

    fetchCertificateObjects();
  }, [certEvents.data, client, packageId, certModuleName]);

  const refresh = useCallback(() => {
    setJobsLoading(true);
    setCertObjectsLoading(true);
    certEvents.refetch();
    window.dispatchEvent(new CustomEvent('certificate-history-updated'));
  }, [certEvents.refetch]);

  // ── Derive certificates from events + objects ─────────────────────────
  const certificates = useMemo(() => {
    const rawMinted = certEvents.data?.data || [];
    return rawMinted
      .filter((e: any) => e.type?.includes('CertificateMintedEvent'))
      .map((e: any) => {
        const txDigest = e.id?.txDigest;
        const objectId = e.parsedJson?.object_id || (txDigest ? digestToObjectId[txDigest] : undefined);
        const objectMeta = objectId ? certObjects[objectId] : undefined;
        
        return {
          id: objectId,
          digest: txDigest || '',
          title: objectMeta?.fields?.certificate_name ? decodeSuiString(objectMeta.fields.certificate_name) : (decodeSuiString(e.parsedJson?.certificate_name) || 'Certificate'),
          studentId: objectMeta?.fields?.student_id ? decodeSuiString(objectMeta.fields.student_id) : (decodeSuiString(e.parsedJson?.student_id) || 'N/A'),
          studentName: objectMeta?.fields?.full_name ? decodeSuiString(objectMeta.fields.full_name) : (decodeSuiString(e.parsedJson?.full_name) || 'N/A'),
          issueDate: objectMeta?.fields?.issue_date ? decodeSuiString(objectMeta.fields.issue_date) : (decodeSuiString(e.parsedJson?.issue_date) || 'N/A'),
          imageUrl: objectMeta?.imageUrl || decodeSuiString(e.parsedJson?.image_url),
          publicUrl: objectMeta?.publicUrl || decodeSuiString(e.parsedJson?.public_url) || decodeSuiString(e.parsedJson?.website_url),
          recipient: e.parsedJson?.recipient || objectMeta?.fields?.recipient,
          time: e.timestampMs ? new Date(Number(e.timestampMs)).toLocaleString('vi-VN') : 'N/A',
        };
      });
  }, [certEvents.data, certObjects, digestToObjectId]);

  return {
    certificates,
    approvals: certificates,
    jobs,
    refresh,
    loading: jobsLoading || certEvents.isLoading || certObjectsLoading,
  };
}

