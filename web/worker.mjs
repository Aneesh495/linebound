import {Board} from '../src/board.mjs';
import {search} from '../src/search.mjs';
import {verifyCertificate} from '../src/oracle.mjs';

self.onmessage = ({data}) => {
  try {
    const board = Board.load(data.position);
    self.postMessage({phase: 'started'});
    const result = search(board, data.options);
    if (result.certificate) result.verification = verifyCertificate(data.position, result.certificate);
    self.postMessage({result});
  } catch (error) {
    self.postMessage({error: error.message});
  }
};
