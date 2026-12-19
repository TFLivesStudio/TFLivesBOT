import {
  ActionRowBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle
} from 'discord.js';
import { TICKET_CATEGORIES, type TicketCategoryKey } from '../../config/constants';

export interface TicketModalField {
  id: string;
  label: string;
  placeholder: string;
  style: TextInputStyle;
  required: boolean;
  maxLength: number;
}

export const TICKET_MODAL_FIELDS: Record<TicketCategoryKey, TicketModalField[]> = {
  general: [
    {
      id: 'subject',
      label: 'Asunto breve',
      placeholder: 'Resume tu duda en una línea',
      style: TextInputStyle.Short,
      required: true,
      maxLength: 100
    },
    {
      id: 'details',
      label: '¿En qué te podemos ayudar?',
      placeholder: 'Describe tu consulta con claridad...',
      style: TextInputStyle.Paragraph,
      required: true,
      maxLength: 800
    }
  ],
  reports: [
    {
      id: 'target',
      label: 'Usuario reportado o tipo de apelación',
      placeholder: 'Ej: @usuario o Apelación de warn/timeout',
      style: TextInputStyle.Short,
      required: true,
      maxLength: 120
    },
    {
      id: 'details',
      label: '¿Qué ocurrió?',
      placeholder: 'Explica los hechos brevemente...',
      style: TextInputStyle.Paragraph,
      required: true,
      maxLength: 800
    },
    {
      id: 'evidence',
      label: 'Pruebas o enlaces (opcional)',
      placeholder: 'Enlaces a capturas, clips o IDs de mensaje',
      style: TextInputStyle.Short,
      required: false,
      maxLength: 300
    }
  ],
  bugs: [
    {
      id: 'location',
      label: '¿Dónde ocurrió el error?',
      placeholder: 'Ej: Servidor, mod, Discord, Dashboard...',
      style: TextInputStyle.Short,
      required: true,
      maxLength: 120
    },
    {
      id: 'details',
      label: '¿Cómo reproducir el bug?',
      placeholder: 'Pasos breves y qué mensaje de error viste...',
      style: TextInputStyle.Paragraph,
      required: true,
      maxLength: 800
    }
  ],
  payments: [
    {
      id: 'order',
      label: 'ID de pedido o producto',
      placeholder: 'Ej: #ORD-1234 o nombre del paquete',
      style: TextInputStyle.Short,
      required: true,
      maxLength: 120
    },
    {
      id: 'details',
      label: 'Describe el problema o consulta',
      placeholder: 'Ej: no recibí mi compra, consulta de factura...',
      style: TextInputStyle.Paragraph,
      required: true,
      maxLength: 800
    }
  ],
  partnerships: [
    {
      id: 'project',
      label: 'Nombre de tu proyecto / canal',
      placeholder: 'Nombre y enlace principal (si aplica)',
      style: TextInputStyle.Short,
      required: true,
      maxLength: 150
    },
    {
      id: 'details',
      label: 'Propuesta o motivo de postulación',
      placeholder: 'Cuéntanos brevemente qué propones o a qué puesto aplicas...',
      style: TextInputStyle.Paragraph,
      required: true,
      maxLength: 800
    }
  ]
};

export function getTicketCategoryMeta(key: string) {
  return TICKET_CATEGORIES.find((c) => c.key === key) ?? TICKET_CATEGORIES[0];
}

export function buildTicketModal(categoryKey: TicketCategoryKey): ModalBuilder {
  const meta = getTicketCategoryMeta(categoryKey);
  const fields = TICKET_MODAL_FIELDS[categoryKey];
  const modal = new ModalBuilder()
    .setCustomId(`ticket:modal:${categoryKey}`)
    .setTitle(meta.labelEs.slice(0, 45));

  for (const field of fields) {
    const input = new TextInputBuilder()
      .setCustomId(field.id)
      .setLabel(field.label)
      .setPlaceholder(field.placeholder)
      .setStyle(field.style)
      .setRequired(field.required)
      .setMaxLength(field.maxLength);
    modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input));
  }

  return modal;
}
