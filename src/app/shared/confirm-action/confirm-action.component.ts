import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';

export interface ConfirmActionData { title:string; detail:string; action:string; }

@Component({
  standalone:true,
  imports:[MatDialogModule,MatButtonModule],
  template:`
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>{{ data.detail }}</mat-dialog-content>
    <mat-dialog-actions align="end">
      <button type="button" mat-button [mat-dialog-close]="false" cdkFocusInitial>Cancelar</button>
      <button type="button" mat-flat-button color="warn" [mat-dialog-close]="true">{{ data.action }}</button>
    </mat-dialog-actions>`
})
export class ConfirmActionComponent {
  readonly data:ConfirmActionData = inject(MAT_DIALOG_DATA);
}
