export type AlertToDeliverType = {
  incidentId: string;
  title: string;
};

export function deliverAlert({ incidentId, title }: AlertToDeliverType) {
  console.log(`[Mock delivery] ${title} (incident ${incidentId})`);
}
