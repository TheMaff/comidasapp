import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { COOKING_NOTE_LIMIT, type CookingRecord } from '../../../domain/entities/dish';

export type CookingNoteDraft = Pick<CookingRecord,'note'|'weekSaver'>;

@Component({
    standalone:true,
    imports:[FormsModule, MatDialogModule, MatButtonModule],
    template:`
        <h2 mat-dialog-title>Nota para la próxima</h2>
        <mat-dialog-content>
            <p class="mb-3">{{ title }}</p>
            <label class="block text-sm font-semibold" for="cooking-note">Tu nota (opcional)</label>
            <textarea id="cooking-note" class="block w-full rounded-md border p-2 mt-1" rows="4"
                [maxLength]="limit" [(ngModel)]="note" placeholder="Ej: hacer el doble de boloñesa"></textarea>
            <label class="flex items-center gap-2 mt-4 text-sm">
                <input type="checkbox" [(ngModel)]="weekSaver"> Salvó la semana
            </label>
        </mat-dialog-content>
        <mat-dialog-actions align="end">
            <button type="button" mat-button mat-dialog-close>Cancelar</button>
            <button type="button" mat-flat-button color="primary" (click)="save()">Guardar nota</button>
        </mat-dialog-actions>
    `,
})
export class CookingNoteDialogComponent {
    private dialog = inject(MatDialogRef<CookingNoteDialogComponent,CookingNoteDraft>);
    private data = inject<{title:string; record:CookingRecord}>(MAT_DIALOG_DATA);
    readonly title = this.data.title;
    readonly limit = COOKING_NOTE_LIMIT;
    note = this.data.record.note;
    weekSaver = this.data.record.weekSaver;

    save() { this.dialog.close({note:this.note.trim(),weekSaver:this.weekSaver}); }
}
