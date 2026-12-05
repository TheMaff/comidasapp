import { ErrorHandler, NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { registerLocaleData } from '@angular/common';
import esCl from '@angular/common/locales/es-CL';

//Modulos
import { AppRoutingModule } from './app-routing.module';

import { provideFirebaseApp, initializeApp } from '@angular/fire/app';
import { provideAuth, getAuth, connectAuthEmulator } from '@angular/fire/auth';

import { ErrorHandlerService } from './core/error-handling/error-handler.service';

import { AppComponent } from './app.component';
import { NopagefoundComponent } from './nopagefound/nopagefound.component';

import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { environment } from '../environments/environment';




registerLocaleData(esCl);

@NgModule({
  declarations: [
    AppComponent,
    NopagefoundComponent
  ],
  imports: [
    BrowserModule,
    AppRoutingModule,
    BrowserAnimationsModule
  ],
  bootstrap: [AppComponent],
  providers: [
    // FirebaseModule,
    provideFirebaseApp(() => initializeApp(environment.firebaseConfig)),
    provideAuth(() => {
      const auth = getAuth();
      if (environment.useFirebaseEmulators) {
        if (!auth.app.options.projectId?.startsWith('demo-')) throw new Error('Se requiere un proyecto demo.');
        connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings:true });
      }
      return auth;
    }),

    { provide: ErrorHandler, useClass: ErrorHandlerService }
  ]
})
export class AppModule { }