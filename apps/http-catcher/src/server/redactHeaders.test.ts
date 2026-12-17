import { redactHeaders } from '@/server/redactHeaders'

describe('redactHeaders', () => {
  it('masque authorization, cookie et proxy-authorization', () => {
    const headers = {
      authorization: 'Bearer abc',
      cookie: 'session=abc',
      'proxy-authorization': 'Basic abc',
    }

    expect(redactHeaders(headers)).toEqual({
      authorization: '***',
      cookie: '***',
      'proxy-authorization': '***',
    })
  })

  it('masque tout en-tête dont le nom contient key, token ou secret', () => {
    const headers = {
      'api-key': 'a',
      'x-csrf-token': 'b',
      'x-client-secret': 'c',
      'X-API-KEY': 'd',
    }

    expect(redactHeaders(headers)).toEqual({
      'api-key': '***',
      'x-csrf-token': '***',
      'x-client-secret': '***',
      'X-API-KEY': '***',
    })
  })

  it('laisse les autres en-têtes intacts', () => {
    const headers = { 'content-type': 'text/plain', origin: 'https://x.localhost' }

    expect(redactHeaders(headers)).toEqual(headers)
  })
})
