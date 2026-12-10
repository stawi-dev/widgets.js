/** Procedures whose request names the partition `id` rather than `partitionId`. */
const ID_BOUND = ["/GetPartition", "/UpdatePartition"];

/**
 * The request that binds a load, check or action to the target partition.
 * Connect JSON rejects unknown fields, so exactly one key is sent.
 */
export function bindingRequest(
  procedure: string,
  partitionId: string,
): Record<string, string> {
  return ID_BOUND.some((suffix) => procedure.endsWith(suffix))
    ? { id: partitionId }
    : { partitionId };
}
